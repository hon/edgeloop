/**
 * PgDataStore — PostgreSQL + TimescaleDB 数据查询层
 *
 * 替代 LocalDataStore 的 PG 端实现，接口与 LocalDataStore 对齐。
 * Scanner、Orchestrator 等消费者通过 DB_KIND 切换使用。
 *
 * @see {@link ./local-store.ts | LocalDataStore} DuckDB 实现
 * @see {@link ../../../../openspec/specs/global/postgresql-timescaledb-migration.md | 迁移设计 §4.2}
 */
import postgres from 'postgres'
import type { SymbolDescriptor, Interval, MarketDataEvent, Candle, EventMeta } from '@hon/trading-agents-types'
import { parseSymbol } from '@hon/trading-agents-types'
import type { QueryOptions, SyncStatus } from './local-store'

/** A 股交易所标识集合（与 LocalDataStore 共用） */
const A_STOCK_EXCHANGES = new Set(['TICKFLOW', 'PYTDX'])

/**
 * 构建 candle 事件的 meta 信息。
 *
 * @param exchange - 交易所
 * @param symbol - 交易对（纯 symbol，如 BTC/USDT）
 * @param ts - K 线时间戳
 * @returns EventMeta
 */
function buildMeta(exchange: string, symbol: string, ts: number): EventMeta {
  return {
    source: 'local',
    symbol: `${exchange}:${symbol}`,
    timestamp: ts,
    receivedAt: Date.now(),
  }
}

/**
 * PG 查询返回的原始行类型。
 */
interface PGCandleRow {
  timestamp_start: number | string
  interval?: string
  open: number | string
  high: number | string
  low: number | string
  close: number | string
  volume: number | string
}

/**
 * PostgreSQL + TimescaleDB 数据查询层。
 *
 * 提供与 {@link LocalDataStore} 相同的查询接口，
 * 底层使用 postgres.js 模板字符串语法替代 DuckDB 的 `$1` 参数。
 *
 * @example
 * ```ts
 * const store = new PgDataStore('postgres://ta:ta_dev@localhost:5432/trading_agents')
 * const events = await store.query({ symbol: 'OKX:BTC/USDT', interval: '1h', from: 0, to: Date.now() })
 * ```
 */
export class PgDataStore {
  private sql: postgres.Sql
  private closed = false

  constructor(connectionString: string) {
    this.sql = postgres(connectionString, {
      max: 10, // Scanner 可并发查询
      idle_timeout: 30,
      connect_timeout: 10,
    })
  }

  /** 检查连接状态 */
  private ensureOpen(): void {
    if (this.closed) {
      throw new Error('PgDataStore 已关闭')
    }
  }

  /**
   * 解析交易对字符串为交易所 + 纯标的信息。
   *
   * @param s - 如 `'OKX:BTC/USDT'`
   * @returns exchange 和纯 symbol
   */
  private parseSymbol(s: string): { exchange: string; pureSymbol: string } {
    const desc = parseSymbol(s)
    const quote = desc.quote ? `/${desc.quote}` : ''
    return {
      exchange: desc.exchange,
      pureSymbol: `${desc.base}${quote}`,
    }
  }

  /**
   * 查询 K 线数据。
   *
   * 根据交易所自动路由到 crypto 或 A 股查询。
   *
   * @param options - 查询选项
   * @returns MarketDataEvent 数组
   */
  async query(options: QueryOptions): Promise<MarketDataEvent[]> {
    this.ensureOpen()
    const { exchange, pureSymbol } = this.parseSymbol(options.symbol)

    if (A_STOCK_EXCHANGES.has(exchange)) {
      const ds = options.dataSource ?? exchange
      return this.queryAKline(exchange, pureSymbol, options.interval, options.from, options.to, ds)
    }
    return this.queryCrypto(exchange || 'OKX', pureSymbol, options.interval, options.from, options.to)
  }

  /**
   * 查询 crypto K 线。
   */
  private async queryCrypto(
    exchange: string,
    symbol: string,
    interval: string,
    from: number,
    to: number,
  ): Promise<MarketDataEvent[]> {
    const rows = await this.sql<PGCandleRow[]>`
      SELECT timestamp_start, open, high, low, close, volume
      FROM kline_crypto
      WHERE exchange = ${exchange}
        AND symbol = ${symbol}
        AND "interval" = ${interval}
        AND timestamp_start >= ${from}
        AND timestamp_start < ${to}
        AND is_complete = TRUE
      ORDER BY timestamp_start ASC
    `
    return rows.map(r => toCandleEvent(exchange, symbol, r))
  }

  /**
   * 查询 A 股 K 线。
   */
  private async queryAKline(
    exchange: string,
    symbol: string,
    interval: string,
    from: number,
    to: number,
    dataSource: string,
  ): Promise<MarketDataEvent[]> {
    // A 股按日期查询，from/to 是 Unix ms，需要转为日期
    const fromDate = new Date(from).toISOString().slice(0, 10)
    const toDate = new Date(to).toISOString().slice(0, 10)

    const rows = await this.sql<PGCandleRow[]>`
      SELECT date_closed AS timestamp_start, open, high, low, close, volume
      FROM kline_a
      WHERE instrument_id = ${symbol}
        AND data_source = ${dataSource}
        AND "interval" = ${interval}
        AND date_closed >= ${fromDate}
        AND date_closed < ${toDate}
      ORDER BY date_closed ASC
    `

    return rows.map(r => {
      // date_closed → Unix ms (使用当天的 00:00 UTC)
      const ts = typeof r.timestamp_start === 'string'
        ? new Date(r.timestamp_start + 'T00:00:00Z').getTime()
        : Number(r.timestamp_start)
      return toCandleEvent(exchange, symbol, { ...r, timestamp_start: ts })
    })
  }

  /**
   * 批量查询。
   *
   * @param queries - 查询选项数组
   * @returns 各查询对应的结果数组
   */
  async batch(queries: QueryOptions[]): Promise<MarketDataEvent[][]> {
    this.ensureOpen()
    if (queries.length === 0) return []
    return Promise.all(queries.map(q => this.query(q)))
  }

  /**
   * 获取可用交易对列表。
   *
   * @param filter - 可选过滤条件
   * @returns SymbolDescriptor 数组
   */
  async getAvailableSymbols(filter?: {
    source?: string
    kind?: 'crypto' | 'a-stock'
  }): Promise<SymbolDescriptor[]> {
    this.ensureOpen()
    const results: SymbolDescriptor[] = []

    if (!filter?.kind || filter.kind === 'crypto') {
      const crypto = filter?.source
        ? await this.sql`SELECT DISTINCT exchange, symbol FROM kline_crypto WHERE exchange = ${filter.source}`
        : await this.sql`SELECT DISTINCT exchange, symbol FROM kline_crypto`
      for (const r of crypto as unknown as Array<{ exchange: string; symbol: string }>) {
        results.push({ exchange: r.exchange, base: r.symbol })
      }
    }

    if (!filter?.kind || filter.kind === 'a-stock') {
      if (filter?.source) {
        const aStock = await this.sql`SELECT DISTINCT instrument_id FROM kline_a WHERE data_source = ${filter.source}`
        for (const r of aStock as unknown as Array<{ instrument_id: string }>) {
          results.push({ exchange: filter.source, base: r.instrument_id })
        }
      } else {
        const aStock = await this.sql`SELECT DISTINCT instrument_id, data_source FROM kline_a`
        for (const r of aStock as unknown as Array<{ instrument_id: string; data_source: string }>) {
          results.push({ exchange: r.data_source, base: r.instrument_id })
        }
      }
    }

    return results
  }

  /**
   * 获取同步状态。
   *
   * @returns 各 exchange/symbol/interval 的同步状态
   */
  async getSyncStatus(): Promise<SyncStatus[]> {
    this.ensureOpen()
    const statuses: SyncStatus[] = []

    // crypto 同步状态
    const crypto = await this.sql`
      SELECT exchange, symbol, "interval",
             MAX(timestamp_start) AS last_ts,
             COUNT(*) AS row_count
      FROM kline_crypto
      GROUP BY exchange, symbol, "interval"
    `
    for (const r of crypto) {
      statuses.push({
        exchange: String(r.exchange),
        symbol: String(r.symbol),
        interval: String(r.interval),
        lastSync: Number(r.last_ts),
        rowCount: Number(r.row_count),
      })
    }

    return statuses
  }

  /**
   * 执行原始 SQL 查询（仅限内部健康检查等受控用途）。
   *
   * ⚠️ 此方法使用 sql.unsafe() 绕过参数化，调用方必须确保 SQL 来源可信。
   * 不接受任何外部用户输入作为 SQL 片段。
   *
   * @param sqlStr - 硬编码的 SQL 语句（不可来自用户输入）
   * @returns 查询结果行数组
   */
  async queryRaw<T = Record<string, unknown>>(sqlStr: string): Promise<T[]> {
    this.ensureOpen()
    return await this.sql.unsafe(sqlStr) as unknown as T[]
  }

  /**
   * 关闭数据库连接。
   */
  async close(): Promise<void> {
    this.closed = true
    await this.sql.end()
  }
}

/**
 * 将 PG 查询行转为 MarketDataEvent (candle 类型)。
 */
function toCandleEvent(
  exchange: string,
  symbol: string,
  row: PGCandleRow,
): MarketDataEvent {
  const ts = Number(row.timestamp_start)
  return {
    type: 'candle' as const,
    meta: buildMeta(exchange, symbol, ts),
    payload: {
      interval: (row.interval || '1h') as Interval,
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: Number(row.volume),
    } satisfies Candle,
  }
}
