import Database from 'duckdb'
import type { Candle, Interval, MarketDataEvent, SymbolDescriptor } from '@hon/trading-agents-types'

/**
 * 本地数据查询选项。
 */
export interface QueryOptions {
  /** 完整交易对字符串，如 `'PYTDX:600519'` 或 `'TICKFLOW:600519'` */
  symbol: string
  /** K 线周期 */
  interval: Interval
  /** 起始时间戳（Unix ms，包含） */
  from: number
  /** 结束时间戳（Unix ms，不包含） */
  to: number
  /** 可选：按数据源过滤。不传则返回所有源的数据 */
  dataSource?: string
}

/**
 * 同步状态条目。
 */
export interface SyncStatus {
  /** 交易所标识 */
  exchange: string
  /** 标的 ID */
  symbol: string
  /** K 线周期 */
  interval: string
  /** 上次同步时间（Unix ms） */
  lastSync: number
  /** 已同步行数 */
  rowCount: number
}

/** kline_crypto 查询结果行类型 */
interface CryptoRow {
  timestamp_start: number
  interval: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

/** kline_a 查询结果行类型 */
interface AStockRow {
  date_closed: string
  interval: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

/**
 * 本地数据存储服务。
 *
 * 从 DuckDB 读取由 sync-engine 同步的历史 K 线数据，返回消费者友好的
 * {@link MarketDataEvent} 格式。按 symbol 前缀自动路由到 `kline_crypto`
 * 或 `kline_a` 表。
 *
 * @example
 * ```ts
 * const store = new LocalDataStore('data/market-data-sync/kline.db')
 * const events = await store.query({
 *   symbol: 'OKX:BTC-USDT',
 *   interval: '1h' as Interval,
 *   from: 1700000000000,
 *   to: 1700086400000,
 * })
 * const symbols = await store.getAvailableSymbols({ kind: 'crypto' })
 * store.close()
 * ```
 */
export class LocalDataStore {
  private db: Database.Database
  private conn: Database.Connection
  private closed = false

  /** A 股数据源的交易所标识集合，用于路由查询到 kline_a 表 */
  private static A_STOCK_EXCHANGES = new Set(['TICKFLOW', 'PYTDX'])

  /**
   * @param dbPath - DuckDB 数据库文件路径
   */
  constructor(private dbPath: string) {
    this.db = new Database.Database(dbPath)
    this.conn = this.db.connect()
  }

  /**
   * 查询单个标的的 K 线数据。
   *
   * 根据 symbol 前缀自动路由：
   * - `TICKFLOW:` / `PYTDX:` → 查询 `kline_a` 表
   * - 其他（含 `OKX:` 和无前缀）→ 查询 `kline_crypto` 表
   *
   * @param options - 查询选项
   * @returns 市场数据事件数组
   *
   * @throws 当 LocalDataStore 已关闭时抛出错误
   */
  async query(options: QueryOptions): Promise<MarketDataEvent[]> {
    this.ensureOpen()
    const { exchange, pureSymbol } = this.parseSymbol(options.symbol)

    if (LocalDataStore.A_STOCK_EXCHANGES.has(exchange)) {
      // 用 exchange 前缀（TICKFLOW/PYTDX）作为默认 dataSource，用户显式传入时覆盖
      const ds = options.dataSource ?? exchange
      return this.queryAKline(exchange, pureSymbol, options.interval, options.from, options.to, ds)
    }
    return this.queryCrypto(exchange || 'OKX', pureSymbol, options.interval, options.from, options.to)
  }

  /**
   * 批量查询多个标的的 K 线数据。
   *
   * 并发执行所有查询（`Promise.all`），返回顺序与输入一致。
   *
   * @param queries - 查询选项数组
   * @returns 各查询对应的市场数据事件数组
   */
  async batch(queries: QueryOptions[]): Promise<MarketDataEvent[][]> {
    this.ensureOpen()
    if (queries.length === 0) return []
    return Promise.all(queries.map(q => this.query(q)))
  }

  /**
   * 获取数据库中全部可用标的。
   *
   * 从 `kline_crypto` 和 `kline_a` 两张表收集去重标的。
   *
   * @param filter - 可选的过滤条件
   * @param filter.source - 按交易所标识过滤
   * @param filter.kind - 按市场类型过滤：`'crypto'` 或 `'a-stock'`
   * @returns 标的描述符数组
   */
  async getAvailableSymbols(filter?: {
    source?: string
    kind?: 'crypto' | 'a-stock'
  }): Promise<SymbolDescriptor[]> {
    this.ensureOpen()
    const results: SymbolDescriptor[] = []

    if (!filter?.kind || filter.kind === 'crypto') {
      let sql = `SELECT DISTINCT exchange, symbol FROM kline_crypto`
      const params: string[] = []
      if (filter?.source) {
        sql += ` WHERE exchange = $1`
        params.push(filter.source)
      }
      const crypto = await this.runQuery<{ exchange: string; symbol: string }>(sql, ...params)
      for (const r of crypto) {
        results.push({ exchange: r.exchange, base: r.symbol })
      }
    }

    if (!filter?.kind || filter.kind === 'a-stock') {
      if (filter?.source) {
        // 按指定数据源过滤
        const sql = `SELECT DISTINCT instrument_id FROM kline_a WHERE data_source = $1`
        const aStock = await this.runQuery<{ instrument_id: string }>(sql, filter.source)
        for (const r of aStock) {
          results.push({ exchange: filter.source, base: r.instrument_id })
        }
      } else {
        // 无 source 过滤时，返回每个 (data_source, instrument_id) 组合
        const sql = `SELECT DISTINCT instrument_id, data_source FROM kline_a`
        const aStock = await this.runQuery<{ instrument_id: string; data_source: string }>(sql)
        for (const r of aStock) {
          results.push({ exchange: r.data_source, base: r.instrument_id })
        }
      }
    }

    return results
  }

  /**
   * 查询各数据源的同步状态。
   *
   * 从 `sync_state` 表读取上次同步时间和行数。
   *
   * @returns 同步状态条目数组（表不存在时返回空数组）
   */
  async getSyncStatus(): Promise<SyncStatus[]> {
    this.ensureOpen()
    try {
      const rows = await this.runQuery<{
        exchange: string
        symbol: string
        interval: string
        last_sync: number
        row_count: number
      }>(`SELECT exchange, symbol, "interval", last_sync, row_count FROM sync_state`)

      return rows.map(r => ({
        exchange: r.exchange,
        symbol: r.symbol,
        interval: r.interval,
        lastSync: r.last_sync,
        rowCount: r.row_count,
      }))
    } catch {
      // sync_state 表不存在时返回空数组
      return []
    }
  }

  /**
   * 释放 DuckDB 连接和数据库资源。
   *
   * 关闭后所有查询方法将抛出错误。
   */
  close(): void {
    this.conn.close()
    this.db.close()
    this.closed = true
  }

  // ─── private ───────────────────────────────────────────

  /** 确保连接未关闭，否则抛出错误 */
  private ensureOpen(): void {
    if (this.closed) throw new Error('LocalDataStore 已关闭')
  }

  /** 解析 symbol 为交易所和纯标的 */
  private parseSymbol(symbol: string): { exchange: string; pureSymbol: string } {
    const colonIndex = symbol.indexOf(':')
    if (colonIndex > 0) {
      return { exchange: symbol.substring(0, colonIndex), pureSymbol: symbol.substring(colonIndex + 1) }
    }
    return { exchange: '', pureSymbol: symbol }
  }

  /** 从 kline_crypto 表查询加密货币 K 线 */
  private async queryCrypto(
    exchange: string,
    symbol: string,
    intervalVal: Interval,
    from: number,
    to: number,
  ): Promise<MarketDataEvent[]> {
    const rows = await this.runQuery<CryptoRow>(
      `SELECT timestamp_start, "interval", open, high, low, close, volume
       FROM kline_crypto
       WHERE exchange = $1 AND symbol = $2 AND "interval" = $3
         AND timestamp_start >= $4 AND timestamp_start < $5
       ORDER BY timestamp_start`,
      exchange, symbol, intervalVal, from, to,
    )

    const now = Date.now()
    return rows.map(r => ({
      type: 'candle' as const,
      meta: {
        source: 'local',
        symbol: `${exchange}:${symbol}`,
        timestamp: r.timestamp_start,
        receivedAt: now,
      },
      payload: {
        interval: r.interval as Interval,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
        volume: r.volume,
      } satisfies Candle,
    }))
  }

  /** 从 kline_a 表查询 A 股 K 线 */
  private async queryAKline(
    exchange: string,
    symbol: string,
    intervalVal: Interval,
    from: number,
    to: number,
    dataSource: string,
  ): Promise<MarketDataEvent[]> {
    const fromDate = new Date(from).toISOString().slice(0, 10)
    const toDate = new Date(to).toISOString().slice(0, 10)

    const sql = `SELECT date_closed, "interval", open, high, low, close, volume
     FROM kline_a
     WHERE instrument_id = $1 AND "interval" = $2
       AND date_closed >= $3 AND date_closed < $4
       AND data_source = $5
     ORDER BY date_closed`
    const params: unknown[] = [symbol, intervalVal, fromDate, toDate, dataSource]

    const rows = await this.runQuery<AStockRow>(sql, ...params)

    const now = Date.now()
    return rows.map(r => ({
      type: 'candle' as const,
      meta: {
        source: 'local',
        symbol: `${exchange}:${symbol}`,
        timestamp: new Date(r.date_closed).getTime(),
        receivedAt: now,
      },
      payload: {
        interval: r.interval as Interval,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
        volume: r.volume,
      } satisfies Candle,
    }))
  }

  /** 执行参数化 SQL 查询并返回结果行数组 */
  private async runQuery<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    return new Promise((resolve, reject) => {
      if (params.length > 0) {
        ;(this.conn.prepare(sql).all as any)(...params, (err: Error | null, rows: unknown) => {
          if (err) reject(err)
          else resolve(rows as T[])
        })
      } else {
        ;(this.conn.all as any)(sql, (err: Error | null, rows: unknown) => {
          if (err) reject(err)
          else resolve(rows as T[])
        })
      }
    })
  }
}
