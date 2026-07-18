/**
 * 交易归档管线服务。
 *
 * 封装「取数 → 解析标的 → 映射 PG 行 → 幂等写入」的核心原语，
 * 为后续 2B（fills 同步）/ 2C（orders 同步）提供基础能力。
 *
 * PG 连接复用 `sync-engine` 现有 `Writer`（经 `getSql()` 暴露的
 * postgres.js 实例），不新建连接池（见 design.md D5）。
 *
 * @example
 * ```ts
 * const writer = new Writer(process.env.DATABASE_URL!)
 * await writer.initialize()
 * const svc = new ArchiveService(writer)
 * const id = await svc.resolveInstrumentId('PUMP-USDT-SWAP')
 * ```
 */
import type { Sql } from 'postgres'
import type { Writer } from '../sink/writer'
import type { FillInfo, ParsedInstrument } from './types'
import type { TradingEngineArchiveClient } from './engine-client'

// OKX /trade/fills 接口硬限 2~3 天留存、忽略 begin 参数，故该常量对拉取行为无效，
// 仅作语义标注（对齐 README "拉最近 2 天"）。不得误以为可调大窗口拉更早数据。
const FILLS_LOOKBACK_MS = 2 * 24 * 60 * 60 * 1000

/** trade_fills 单行列数（用于分批写入，避免超 PG 参数上限，见 lesson-026）。 */
const FILLS_COLUMNS_PER_ROW = 12

/** trade_fills 插入列（与 003-add-trade-archive.sql 表结构顺序一致，id/synced_at 由 DB 自填）。 */
const FILLS_COLUMNS = [
  'order_id', 'instrument_id', 'trade_id', 'side', 'pos_side',
  'fill_px', 'fill_qty', 'fill_time', 'fee', 'fee_ccy', 'pnl', 'raw_json',
] as const

/** OKX 历史订单同步默认回溯窗口（30 天，毫秒）。orders 为低频全量同步，窗口宽于 fills。 */
const ORDERS_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000

/** 归档同步每分钟调用上限（默认 600，留 OKX 余量；归档节奏慢，简单计数足够，不引令牌桶库）。 */
const ARCHIVE_SYNC_RATE_LIMIT = 600

/**
 * 归档同步频率限制错误。
 *
 * 当 `syncFills` / `syncOrders` 在进程内每分钟累计调用超过上限时抛出，
 * 由 CLI / server 捕获记日志而非崩溃。
 */
export class RateLimitError extends Error {
  constructor(limit: number) {
    super(`归档同步频率超限（>${limit}/分钟），请稍后重试`)
    this.name = 'RateLimitError'
  }
}

/**
 * 将 OKX 毫秒时间字段安全转为 `Date`，非法值（缺失/空串/非数字）返回 `null`。
 *
 * 直接 `new Date(o.cTime)` 在字段缺失或非法时产生 `Invalid Date`，
 * postgres.js 序列化 `Date` 时 `toISOString()` 抛 `RangeError`，会导致整批 INSERT 崩溃。
 * 此处显式兜底，保证单条脏数据不中断批量同步。
 *
 * @param value - OKX 返回的 Unix 毫秒（number 或数字字符串）
 * @returns 对应 `Date`，或 `null`（当值缺失/无法解析时）
 */
function toSafeTimestamp(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') return null
  const ms = Number(value)
  if (Number.isNaN(ms)) return null
  return new Date(ms)
}

/** trade_orders 单行列数（用于分批写入，避免超 PG 参数上限，见 lesson-026）。 */
const ORDERS_COLUMNS_PER_ROW = 18

/** trade_orders 插入列（与 003-add-trade-archive.sql 表结构顺序一致，id/synced_at 由 DB 自填）。 */
const ORDERS_COLUMNS = [
  'order_id', 'instrument_id', 'side', 'pos_side', 'order_type',
  'sz', 'px', 'fill_sz', 'avg_px', 'state', 'category',
  'c_time', 'u_time', 'pnl', 'fill_fee', 'fill_fee_ccy', 'lever', 'raw_json',
] as const

/**
 * 将 OKX `lever` 字符串解析为 INTEGER。
 *
 * DDL 中 `trade_orders.lever` 为 `INTEGER`，而 `OrderHistoryInfo.lever` 是字符串。
 * 非数字 / 空值兜底为 `null`，避免整行写入失败（原始值仍存于 `raw_json`）。
 *
 * @param lever - OKX 杠杆字符串（如 `'10'`）
 * @returns 解析后的整数，或 `null`
 */
function parseLever(lever: string): number | null {
  if (!lever) return null
  const n = parseInt(lever, 10)
  return Number.isFinite(n) ? n : null
}

/** OKX 合约后缀 → 标准 instrument_type 映射。无后缀（如 `BTC-USDT`）即现货。 */
const INST_TYPE_SUFFIX: Record<string, string> = {
  SWAP: 'perpetual',
  FUTURES: 'future',
  OPT: 'option',
}

/** 归档数据固定归属的交易所与市场类型 */
const EXCHANGE = 'OKX'
const MARKET_TYPE = 'crypto'

/** 单例：解析后的结果缓存，避免同一 instId 重复解析（纯函数结果，进程内有效） */
const parseCache = new Map<string, ParsedInstrument>()

/**
 * 将 OKX `instId` 解析为标的维度。
 *
 * 形如 `PUMP-USDT-SWAP` / `BTC-USDT` / `ETH-USD-FUTURES`。
 * `exchange` 固定 `OKX`，`marketType` 固定 `crypto`，
 * `instrumentType` 由后缀推断（SWAP→perpetual、FUTURES→future、
 * OPT→option；无后缀的现货如 `BTC-USDT` 默认 spot），`symbol` 为去掉
 * 后缀标识后的主体。
 *
 * @param instId - OKX 合约 ID（如 `PUMP-USDT-SWAP`）
 * @returns 解析后的标的维度
 */
export function parseInstrument(instId: string): ParsedInstrument {
  const cached = parseCache.get(instId)
  if (cached) return cached

  const parts = instId.split('-')
  const last = parts[parts.length - 1]?.toUpperCase() ?? ''
  const instrumentType = INST_TYPE_SUFFIX[last] ?? 'spot'
  const symbol = INST_TYPE_SUFFIX[last] ? parts.slice(0, -1).join('-') : instId

  const result: ParsedInstrument = { exchange: EXCHANGE, symbol, marketType: MARKET_TYPE, instrumentType }
  parseCache.set(instId, result)
  return result
}

/**
 * 交易归档服务。
 *
 * 持有 `Writer` 实例，提供 instId 解析与 instruments UUID 解析
 * （查/upsert，保证 FK 永不悬空）。
 */
/** ArchiveService 构造选项。 */
export interface ArchiveServiceOptions {
  /** 每分钟调用上限（syncFills + syncOrders 合计），默认 {@link ARCHIVE_SYNC_RATE_LIMIT}。 */
  rateLimitPerMin?: number
}

export class ArchiveService {
  /** postgres.js 实例（来自注入的 Writer） */
  private readonly sql: Sql

  /** 进程内每分钟调用计数（syncFills + syncOrders 合计），超阈值抛 {@link RateLimitError}。 */
  private syncCallCount = 0

  /** 每分钟调用上限。 */
  private readonly rateLimitPerMin: number

  /**
   * @param writer - 已初始化的 `Writer` 实例（PG 连接复用其底层连接）
   * @param options - 可选配置（频率限制阈值）
   */
  constructor(private readonly writer: Writer, options: ArchiveServiceOptions = {}) {
    this.sql = writer.getSql()
    this.rateLimitPerMin = options.rateLimitPerMin ?? ARCHIVE_SYNC_RATE_LIMIT
  }

  /**
   * 清零频率限制计数（server 内由 setInterval 每分钟调用，CLI 单次运行无所谓）。
   */
  resetRateLimit(): void {
    this.syncCallCount = 0
  }

  /**
   * 频率限制预检：累计调用超阈值则抛 {@link RateLimitError}。
   *
   * @throws {RateLimitError} 当本分钟累计调用超过上限时
   */
  private assertWithinRateLimit(): void {
    if (this.syncCallCount >= this.rateLimitPerMin) {
      throw new RateLimitError(this.rateLimitPerMin)
    }
    this.syncCallCount++
  }

  /**
   * 解析 OKX `instId` 对应的 `instruments.id`（UUID）。
   *
   * 流程：
   * 1. 按 `(exchange, symbol)` 查 `instruments` 取 `id`；
   * 2. 未命中则最小 upsert 一条 `instruments` 行
   *    （`ON CONFLICT (exchange, symbol) DO NOTHING RETURNING id`）；
   * 3. 仍为空（并发竞态下的极端情况）则回查一次。
   *
   * 整个流程保证返回的 `id` 非空，使 `trade_fills` / `trade_orders`
   * 的外键永不悬空。
   *
   * @param instId - OKX 合约 ID（如 `PUMP-USDT-SWAP`）
   * @returns 对应 `instruments` 行的 UUID
   * @throws 当 instruments 表不可达或 upsert 后仍无法解析时抛出错误
   */
  async resolveInstrumentId(instId: string): Promise<string> {
    const { symbol, instrumentType } = parseInstrument(instId)

    const existing = await this.sql<{ id: string }[]>`
      SELECT id FROM instruments WHERE exchange = ${EXCHANGE} AND symbol = ${symbol}
    `
    if (existing.length > 0) return existing[0].id

    const inserted = await this.sql<{ id: string }[]>`
      INSERT INTO instruments (exchange, symbol, market_type, instrument_type, status, metadata, created_at)
      VALUES (${EXCHANGE}, ${symbol}, ${MARKET_TYPE}, ${instrumentType}, 'active',
              ${this.sql.json({ okxInstId: instId })}, now())
      ON CONFLICT (exchange, symbol) DO NOTHING
      RETURNING id
    `
    if (inserted.length > 0) return inserted[0].id

    // 并发竞态：另一条写入抢先插入了同一行，回查一次
    const retry = await this.sql<{ id: string }[]>`
      SELECT id FROM instruments WHERE exchange = ${EXCHANGE} AND symbol = ${symbol}
    `
    if (retry.length > 0) return retry[0].id

    throw new Error(`无法解析 instruments.id：instId=${instId}`)
  }

  /**
   * 同步最近 2 天 OKX 成交明细到 `trade_fills`。
   *
   * 流程：经传入的 gRPC 客户端拉取最近 2 天成交 → 逐条
   * `resolveInstrumentId(instId)` 解析外键 → 映射为 `trade_fills` 行 →
   * 分批幂等 upsert（`ON CONFLICT (instrument_id, trade_id) DO NOTHING`）。
   * 重复同步同一条成交不会新增行、不报错。
   *
   * @param client - 已初始化的 `TradingEngineArchiveClient`（注入以支持测试 mock）
   * @param now - 当前时间戳（Unix 毫秒），默认 `Date.now()`，便于测试注入
   * @returns 实际写入（非冲突忽略）的行数
   * @throws 当 gRPC 拉取失败或 `instruments` 解析失败时向上传播错误
   */
  async syncFills(client: TradingEngineArchiveClient, now: number = Date.now()): Promise<number> {
    this.assertWithinRateLimit()
    const begin = now - FILLS_LOOKBACK_MS
    // OKX 不支持 instType=ALL，须逐品类查询合并，避免非 SWAP 成交静默丢失
    const instTypes = ['SWAP', 'SPOT', 'FUTURES', 'MARGIN', 'OPTION']
    const fills = (await Promise.all(
      instTypes.map((it) => client.getFills({ exchange: EXCHANGE, instType: it, begin, limit: 100 })),
    )).flat()

    if (fills.length === 0) return 0

    const rows = await Promise.all(fills.map(async (f) => ({
      order_id: f.orderId,
      instrument_id: await this.resolveInstrumentId(f.instId),
      trade_id: f.tradeId,
      side: f.side,
      pos_side: f.posSide,
      fill_px: f.fillPx,
      fill_qty: f.fillQty,
      fill_time: toSafeTimestamp(f.fillTime), // ponytail: 复用 syncOrders 的防御性解析，脏 fillTime 置 NULL 而非崩溃/静默写 epoch
      fee: f.fee,
      fee_ccy: f.feeCcy,
      pnl: f.pnl,
      // FillInfo 是镜像 proto 的纯数据结构（全 string/number 字段），断言为 json() 参数类型以存入 raw_json
      raw_json: this.sql.json(f as unknown as Parameters<typeof this.sql.json>[0]),
    })))

    let written = 0
    const maxRowsPerBatch = Math.floor(30000 / FILLS_COLUMNS_PER_ROW)
    for (let i = 0; i < rows.length; i += maxRowsPerBatch) {
      const batch = rows.slice(i, i + maxRowsPerBatch)
      const result = await this.sql`
        INSERT INTO trade_fills ${this.sql(batch, ...FILLS_COLUMNS)}
        ON CONFLICT (instrument_id, trade_id) DO NOTHING
      `
      // result.count 为实际插入行数（DO NOTHING 忽略的冲突行不计），准确反映幂等写入
      written += result.count ?? batch.length
    }
    return written
  }

  /**
   * 同步 OKX 历史订单到 `trade_orders`。
   *
   * 流程：经传入的 gRPC 客户端拉取历史订单（`begin = now - ORDERS_LOOKBACK_MS`）
   * → 逐条 `resolveInstrumentId(instId)` 解析外键 → 映射为 `trade_orders` 行 →
   * 分批幂等 upsert（`ON CONFLICT (instrument_id, order_id) DO UPDATE` 更新状态）。
   * 订单状态会随时间变化，故重复同步时更新而非忽略（与 fills 的 `DO NOTHING` 不同）。
   *
   * @param client - 已初始化的 `TradingEngineArchiveClient`（注入以支持测试 mock）
   * @param now - 当前时间戳（Unix 毫秒），默认 `Date.now()`，便于测试注入
   * @returns 实际写入（非冲突忽略）的行数
   * @throws 当 gRPC 拉取失败或 `instruments` 解析失败时向上传播错误
   */
  async syncOrders(client: TradingEngineArchiveClient, now: number = Date.now()): Promise<number> {
    this.assertWithinRateLimit()
    const begin = now - ORDERS_LOOKBACK_MS
    // OKX 不支持 instType=ALL，须逐品类查询合并，避免非 SWAP 订单静默丢失
    const instTypes = ['SWAP', 'SPOT', 'FUTURES', 'MARGIN', 'OPTION']
    const orders = (await Promise.all(
      instTypes.map((it) => client.getOrdersHistory({ exchange: EXCHANGE, instType: it, begin, limit: 100 })),
    )).flat()

    if (orders.length === 0) return 0

    const rows = await Promise.all(orders.map(async (o) => ({
      order_id: o.orderId,
      instrument_id: await this.resolveInstrumentId(o.instId),
      side: o.side,
      pos_side: o.posSide,
      order_type: o.orderType,
      sz: o.sz,
      px: o.px || null,
      fill_sz: o.fillSz,
      avg_px: o.avgPx || null,
      state: o.state,
      category: o.category || null,
      c_time: toSafeTimestamp(o.cTime),
      u_time: toSafeTimestamp(o.uTime),
      pnl: o.pnl,
      fill_fee: o.fillFee,
      fill_fee_ccy: o.fillFeeCcy,
      lever: parseLever(o.lever),
      // OrderHistoryInfo 是镜像 proto 的纯数据结构（全 string/number 字段），断言为 json() 参数类型以存入 raw_json
      raw_json: this.sql.json(o as unknown as Parameters<typeof this.sql.json>[0]),
    })))

    let written = 0
    const maxRowsPerBatch = Math.floor(30000 / ORDERS_COLUMNS_PER_ROW)
    for (let i = 0; i < rows.length; i += maxRowsPerBatch) {
      const batch = rows.slice(i, i + maxRowsPerBatch)
      const result = await this.sql`
        INSERT INTO trade_orders ${this.sql(batch, ...ORDERS_COLUMNS)}
        ON CONFLICT (instrument_id, order_id) DO UPDATE SET
          side = EXCLUDED.side,
          pos_side = EXCLUDED.pos_side,
          order_type = EXCLUDED.order_type,
          sz = EXCLUDED.sz,
          px = EXCLUDED.px,
          fill_sz = EXCLUDED.fill_sz,
          avg_px = EXCLUDED.avg_px,
          state = EXCLUDED.state,
          category = EXCLUDED.category,
          c_time = EXCLUDED.c_time,
          u_time = EXCLUDED.u_time,
          pnl = EXCLUDED.pnl,
          fill_fee = EXCLUDED.fill_fee,
          fill_fee_ccy = EXCLUDED.fill_fee_ccy,
          lever = EXCLUDED.lever,
          raw_json = EXCLUDED.raw_json,
          synced_at = NOW()
      `
      // result.count 为实际写入/更新行数
      written += result.count ?? batch.length
    }
    return written
  }
}
