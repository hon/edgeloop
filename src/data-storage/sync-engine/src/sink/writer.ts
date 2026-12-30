/**
 * Writer — PostgreSQL + TimescaleDB 批量写入器
 *
 * 使用 postgres.js 驱动，通过 INSERT ... ON CONFLICT DO NOTHING
 * 实现批量幂等写入，替换 DuckDB 的逐行 try-catch 模式。
 *
 * @see {@link ./types.ts | DbWriter 接口}
 * @see {@link ../../../../openspec/specs/global/postgresql-timescaledb-migration.md | 迁移设计 §4.1}
 */
import postgres from 'postgres'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DbWriter } from './types'
import type { CryptoKlineRow, AKlineRow, InstrumentsRow } from './schema'
import type {
  AdjustFactorRow,
  StockInfoRow,
  PytdxFinancialRow,
  PytdxXdxrRow,
  PytdxCategoryRow,
} from './types'

/**
 * PostgreSQL 单查询最大参数数量（留 50% 安全余量，PG 硬限制 65534）。
 * postgres.js 将每行对象的每个属性转为一个 SQL 参数，多个行组成多行 VALUES 子句。
 * 当总参数数超过 PG 限制时，PG 返回 MAX_PARAMETERS_EXCEEDED 错误。
 */
const MAX_PG_PARAMS = 30000

/**
 * 按 PG 参数上限分批切分行数组。
 *
 * 防止 postgres.js 多行 INSERT 时参数数超过 PostgreSQL 硬限制（65534）。
 * 适用于所有 insertXxx 方法。
 *
 * @param rows - 要写入的行数组
 * @param columnsPerRow - 每行的列数（即每行产生的 SQL 参数数）
 * @returns 安全批次数组，每批不超过 MAX_PG_PARAMS / columnsPerRow 行
 */
function chunkRows<T>(rows: T[], columnsPerRow: number): T[][] {
  const maxRowsPerBatch = Math.floor(MAX_PG_PARAMS / columnsPerRow)
  if (maxRowsPerBatch <= 0 || rows.length <= maxRowsPerBatch) return [rows]
  const batches: T[][] = []
  for (let i = 0; i < rows.length; i += maxRowsPerBatch) {
    batches.push(rows.slice(i, i + maxRowsPerBatch))
  }
  return batches
}

/** kline_crypto 插入列名（与 PG schema 字段顺序一致） */
const CRYPTO_COLUMNS = [
  'exchange', 'symbol', 'interval', 'timestamp_start',
  'open', 'high', 'low', 'close', 'volume',
  'quote_volume', 'trades_count', 'taker_buy_volume', 'taker_buy_quote',
  'open_interest', 'is_complete',
] as const

/** kline_a 插入列名 */
const A_STOCK_COLUMNS = [
  'instrument_id', 'data_source', 'interval', 'date_closed',
  'open', 'high', 'low', 'close', 'volume',
  'amount', 'adjust_flag', 'change_ratio', 'turnover_rate', 'trade_days',
] as const

/** adjust_factor_a 插入列名 */
const ADJUST_FACTOR_COLUMNS = [
  'instrument_id', 'data_source', 'date', 'adj_factor',
] as const

/** stock_info 插入列名 */
const STOCK_INFO_COLUMNS = [
  'instrument_id', 'data_source', 'stock_name',
  'list_date', 'delist_date', 'market', 'industry', 'status',
] as const

/** pytdx_financial 插入列名 */
const PYTDX_FINANCIAL_COLUMNS = [
  'instrument_id', 'data_source', 'report_date',
  'eps', 'roe', 'profit_yoy', 'gross_margin', 'debt_ratio',
] as const

/** pytdx_xdxr 插入列名 */
const PYTDX_XDXR_COLUMNS = [
  'instrument_id', 'data_source', 'ex_date',
  'category', 'fenghong_before', 'fenghong_after',
] as const

/** pytdx_category 插入列名 */
const PYTDX_CATEGORY_COLUMNS = [
  'instrument_id', 'data_source', 'category_name', 'category_type',
] as const

/** instruments 插入列名 */
const INSTRUMENTS_COLUMNS = [
  'id', 'exchange', 'symbol', 'market_type', 'instrument_type',
  'name', 'status', 'metadata', 'created_at',
] as const

/**
 * PostgreSQL + TimescaleDB 写入器。
 *
 * 实现 {@link DbWriter} 接口，使用 postgres.js 驱动进行批量写入。
 * 通过 INSERT ... ON CONFLICT DO NOTHING 保证幂等性。
 *
 * @example
 * ```ts
 * const writer = new Writer('postgres://ta:ta_dev@localhost:5432/edgeloop')
 * await writer.initialize()
 * await writer.insertCrypto([{ exchange: 'OKX', symbol: 'BTC/USDT', ... }])
 * await writer.close()
 * ```
 */
export class Writer implements DbWriter {
  private sql: postgres.Sql

  /**
   * @param connectionString - PostgreSQL 连接字符串
   */
  constructor(connectionString: string) {
    this.sql = postgres(connectionString, {
      max: 1, // sync-engine 单线程写入，单连接足够
    })
  }

  /**
   * 初始化表结构并验证连接可用性。
   *
   * 1. 按文件名升序扫描 `migrations/` 目录并依次执行所有 `.sql`（幂等建表，
   *    使 001/002/003 及未来迁移按 `NNN-` 前缀顺序自动生效，修复原硬编码单文件导致 002 失联的问题）
   * 2. 执行 SELECT 1 验证连接（最多重试 5 次）
   *
   * 任一迁移执行失败立即抛出错误（fail-fast）；已执行迁移因 `IF NOT EXISTS` 可安全重跑。
   * 目录定位失败（tsup 产物与 tsx 源码两种形态均找不到）时仅警告并跳过，不阻塞连接就绪。
   *
   * @throws 迁移执行失败或 5 次重试后连接仍不可用时抛出错误
   */
  async initialize(): Promise<void> {
    // 执行迁移 SQL — 按文件名升序扫描 migrations/ 目录下所有 .sql（替代硬编码单文件）
    const moduleDir = path.dirname(fileURLToPath(import.meta.url))
    let migrationsDir = path.resolve(moduleDir, '..', '..', 'migrations')
    if (!fs.existsSync(migrationsDir)) {
      // 回退：可能从不同工作目录运行（tsx 源码模式）
      migrationsDir = path.resolve(process.cwd(), 'src', 'data-storage', 'sync-engine', 'migrations')
    }

    if (fs.existsSync(migrationsDir)) {
      // ponytail: 默认字典序，依赖 `NNN-` 零填充命名约定（当前最大 003）。
      // 若迁移数 ≥ 1000，需改用 localeCompare({ numeric: true })，但那会掩盖命名违规，暂不引入。
      const files = fs.readdirSync(migrationsDir)
        .filter((f) => f.endsWith('.sql'))
        .sort() // 文件名升序：001- < 002- < 003- …
      for (const file of files) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8')
        await this.sql.unsafe(sql)
      }
    } else {
      console.warn('[Writer] 找不到 migrations 目录，跳过自动迁移')
    }

    // 连接就绪检查（重试）
    await this.ensureConnection()
  }

  /**
   * 连接就绪检查，失败时重试。
   *
   * @param retries - 最大重试次数
   * @param delayMs - 每次重试间隔（毫秒）
   * @throws 重试耗尽后抛出错误
   */
  private async ensureConnection(retries = 5, delayMs = 2000): Promise<void> {
    for (let i = 0; i < retries; i++) {
      try {
        await this.sql`SELECT 1`
        return
      } catch (err) {
        if (i === retries - 1) {
          throw new Error(`PG 连接失败（已重试 ${retries} 次）: ${String(err)}`)
        }
        console.warn(`[Writer] 连接重试 ${i + 1}/${retries}...`)
        await new Promise(resolve => setTimeout(resolve, delayMs))
      }
    }
  }

  /**
   * 批量插入 crypto K 线数据。
   *
   * 使用 INSERT ... ON CONFLICT DO NOTHING，重复写入不产生副作用。
   *
   * @param rows - K 线行数组（camelCase 属性）
   */
  async insertCrypto(rows: CryptoKlineRow[]): Promise<void> {
    if (rows.length === 0) return
    const batches = chunkRows(rows, CRYPTO_COLUMNS.length)
    for (const batch of batches) {
      const values = batch.map(r => ({
        exchange: r.exchange,
        symbol: r.symbol,
        interval: r.interval,
        timestamp_start: r.timestampStart,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
        volume: r.volume,
        quote_volume: r.quoteVolume,
        trades_count: r.tradesCount,
        taker_buy_volume: r.takerBuyVolume,
        taker_buy_quote: r.takerBuyQuote,
        open_interest: r.openInterest,
        is_complete: r.isComplete,
      }))
      await this.sql`
        INSERT INTO kline_crypto ${this.sql(values, ...CRYPTO_COLUMNS)}
        ON CONFLICT (exchange, symbol, "interval", timestamp_start) DO NOTHING
      `
    }
  }

  /**
   * 批量插入 A 股 K 线数据。
   *
   * @param rows - A 股 K 线行数组（camelCase 属性）
   */
  async insertAStock(rows: AKlineRow[]): Promise<void> {
    if (rows.length === 0) return
    const batches = chunkRows(rows, A_STOCK_COLUMNS.length)
    for (const batch of batches) {
      const values = batch.map(r => ({
        instrument_id: r.instrumentId,
        data_source: r.dataSource,
        interval: r.interval,
        date_closed: r.dateClosed,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
        volume: r.volume,
        amount: r.amount,
        adjust_flag: r.adjustFlag,
        change_ratio: r.changeRatio,
        turnover_rate: r.turnoverRate,
        trade_days: r.tradeDays,
      }))
      await this.sql`
        INSERT INTO kline_a ${this.sql(values, ...A_STOCK_COLUMNS)}
        ON CONFLICT (instrument_id, "interval", date_closed, adjust_flag, data_source) DO NOTHING
      `
    }
  }

  /**
   * 批量插入复权因子。
   *
   * @param rows - 复权因子行数组（camelCase 属性）
   */
  async insertAdjustFactor(rows: AdjustFactorRow[]): Promise<void> {
    if (rows.length === 0) return
    const batches = chunkRows(rows, ADJUST_FACTOR_COLUMNS.length)
    for (const batch of batches) {
      const values = batch.map(r => ({
        instrument_id: r.instrumentId,
        data_source: r.dataSource,
        date: r.date,
        adj_factor: r.adjFactor,
      }))
      await this.sql`
        INSERT INTO adjust_factor_a ${this.sql(values, ...ADJUST_FACTOR_COLUMNS)}
        ON CONFLICT (instrument_id, date, data_source) DO NOTHING
      `
    }
  }

  /**
   * 批量插入股票基本信息。
   *
   * @param rows - 股票信息行数组（camelCase 属性）
   */
  async insertStockInfo(rows: StockInfoRow[]): Promise<void> {
    if (rows.length === 0) return
    const batches = chunkRows(rows, STOCK_INFO_COLUMNS.length)
    for (const batch of batches) {
      const values = batch.map(r => ({
        instrument_id: r.instrumentId,
        data_source: r.dataSource,
        stock_name: r.stockName,
        list_date: r.listDate,
        delist_date: r.delistDate,
        market: r.market,
        industry: r.industry,
        status: r.status,
      }))
      await this.sql`
        INSERT INTO stock_info ${this.sql(values, ...STOCK_INFO_COLUMNS)}
        ON CONFLICT (instrument_id, data_source) DO NOTHING
      `
    }
  }

  /**
   * 批量插入财务数据。
   *
   * @param rows - 财务数据行数组（camelCase 属性）
   */
  async insertPytdxFinancial(rows: PytdxFinancialRow[]): Promise<void> {
    if (rows.length === 0) return
    const batches = chunkRows(rows, PYTDX_FINANCIAL_COLUMNS.length)
    for (const batch of batches) {
      const values = batch.map(r => ({
        instrument_id: r.instrumentId,
        data_source: r.dataSource,
        report_date: r.reportDate,
        eps: r.eps,
        roe: r.roe,
        profit_yoy: r.profitYoy,
        gross_margin: r.grossMargin,
        debt_ratio: r.debtRatio,
      }))
      await this.sql`
        INSERT INTO pytdx_financial ${this.sql(values, ...PYTDX_FINANCIAL_COLUMNS)}
        ON CONFLICT (instrument_id, report_date) DO NOTHING
      `
    }
  }

  /**
   * 批量插入除权除息数据。
   *
   * @param rows - 除权除息行数组（camelCase 属性）
   */
  async insertPytdxXdxr(rows: PytdxXdxrRow[]): Promise<void> {
    if (rows.length === 0) return
    const batches = chunkRows(rows, PYTDX_XDXR_COLUMNS.length)
    for (const batch of batches) {
      const values = batch.map(r => ({
        instrument_id: r.instrumentId,
        data_source: r.dataSource,
        ex_date: r.exDate,
        category: r.category,
        fenghong_before: r.fenghongBefore,
        fenghong_after: r.fenghongAfter,
      }))
      await this.sql`
        INSERT INTO pytdx_xdxr ${this.sql(values, ...PYTDX_XDXR_COLUMNS)}
        ON CONFLICT (instrument_id, ex_date, category) DO NOTHING
      `
    }
  }

  /**
   * 批量插入行业分类数据。
   *
   * @param rows - 行业分类行数组（camelCase 属性）
   */
  async insertPytdxCategory(rows: PytdxCategoryRow[]): Promise<void> {
    if (rows.length === 0) return
    const batches = chunkRows(rows, PYTDX_CATEGORY_COLUMNS.length)
    for (const batch of batches) {
      const values = batch.map(r => ({
        instrument_id: r.instrumentId,
        data_source: r.dataSource,
        category_name: r.categoryName,
        category_type: r.categoryType,
      }))
      await this.sql`
        INSERT INTO pytdx_category ${this.sql(values, ...PYTDX_CATEGORY_COLUMNS)}
        ON CONFLICT (instrument_id, category_name, category_type) DO NOTHING
      `
    }
  }

  /**
   * 批量插入标的元数据。
   *
   * @param rows - 标的元数据行数组（camelCase 属性）
   */
  async insertInstruments(rows: InstrumentsRow[]): Promise<void> {
    if (rows.length === 0) return
    const batches = chunkRows(rows, INSTRUMENTS_COLUMNS.length)
    for (const batch of batches) {
      const values = batch.map(r => ({
        id: r.id ?? undefined,
        exchange: r.exchange,
        symbol: r.symbol,
        market_type: r.marketType,
        instrument_type: r.instrumentType,
        name: r.name,
        status: r.status,
        metadata: r.metadata ? this.sql.json(r.metadata as unknown as postgres.JSONValue) : undefined,
        created_at: r.createdAt,
      }))
      await this.sql`
        INSERT INTO instruments ${this.sql(values, ...INSTRUMENTS_COLUMNS)}
        ON CONFLICT (exchange, symbol) DO NOTHING
      `
    }
  }

  /**
   * 获取底层 postgres.js Sql 实例，用于执行自定义查询。
   *
   * 供编排层 auth 路由等组件访问 users 表等非 sync-engine
   * 管理的业务表。
   *
   * @returns postgres.js Sql 实例
   */
  getSql(): postgres.Sql {
    return this.sql
  }

  /**
   * 查询指定标的指定周期在 DB 中的最大时间戳。
   *
   * Crypto 数据查 kline_crypto，A 股查 kline_a。
   *
   * @param exchange - 交易所/数据源名称
   * @param symbol - 交易对/证券代码
   * @param interval - K 线周期
   * @returns 最大 timestamp_start，无数据返回 null
   */
  async getMaxTimestamp(exchange: string, symbol: string, interval: string): Promise<number | null> {
    const aStockSources = ['TICKFLOW', 'PYTDX']
    if (aStockSources.includes(exchange)) {
      // kline_a 的时间字段为 date_closed (DATE 类型)，需转换为 Unix ms
      const rows = await this.sql<{ max_ts: number | null }[]>`
        SELECT MAX(EXTRACT(EPOCH FROM date_closed) * 1000)::bigint AS max_ts
        FROM kline_a
        WHERE instrument_id = ${symbol}
          AND interval = ${interval}
          AND data_source = ${exchange}
      `
      return rows[0]?.max_ts != null ? Number(rows[0].max_ts) : null
    }
    const rows = await this.sql<{ max_ts: number | null }[]>`
      SELECT MAX(timestamp_start) AS max_ts
      FROM kline_crypto
      WHERE exchange = ${exchange}
        AND symbol = ${symbol}
        AND interval = ${interval}
    `
    return rows[0]?.max_ts != null ? Number(rows[0].max_ts) : null
  }

  /**
   * 关闭数据库连接。
   *
   * 调用后不可再执行写入操作。
   */
  async close(): Promise<void> {
    await this.sql.end()
  }
}
