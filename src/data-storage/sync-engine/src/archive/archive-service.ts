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
import type { ParsedInstrument } from './types'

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
export class ArchiveService {
  /** postgres.js 实例（来自注入的 Writer） */
  private readonly sql: Sql

  /**
   * @param writer - 已初始化的 `Writer` 实例（PG 连接复用其底层连接）
   */
  constructor(private readonly writer: Writer) {
    this.sql = writer.getSql()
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
}
