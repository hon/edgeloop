import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type {
  HistoricalQuery,
  MarketDataEvent,
  SymbolDescriptor,
  Candle,
  Interval,
} from '@hon/trading-agents-types'
import { Observable } from 'rxjs'
import { LocalDb } from './db'

/** kline_crypto 表的行类型 */
interface CryptoRow {
  timestamp_start: number
  interval: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

/** kline_a 表的行类型 */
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
 * 本地数据源插件。
 *
 * 从 DuckDB 读取 K 线数据而非远程 API。注册为 `local` 数据源，
 * Scanner 可无感切换，无需修改上层消费逻辑。
 *
 * 生命周期：
 * 1. `connect()` — 打开 DuckDB 连接
 * 2. `availableSymbols()` — 获取数据库中全部标的
 * 3. `fetchHistorical()` — 按时间范围查询 K 线
 * 4. `disconnect()` — 关闭连接
 *
 * @example
 * ```ts
 * const plugin = new LocalDataSourcePlugin('data/market-data-sync/kline.db')
 * await plugin.connect()
 * const data = await plugin.fetchHistorical({
 *   type: 'candle',
 *   symbol: 'OKX:BTC-USDT-SWAP',
 *   interval: interval('1h'),
 *   from: 1700000000000,
 *   to: 1700086400000,
 * })
 * ```
 */
export class LocalDataSourcePlugin implements DataSourcePlugin {
  /** 插件唯一标识 */
  id = 'local'
  private db: LocalDb | null = null

  /**
   * @param dbPath - DuckDB 数据库文件路径
   */
  constructor(private dbPath: string = 'data/market-data-sync/kline.db') {}

  /**
   * 建立数据库连接。
   *
   * @param _config - 预留的连接参数（当前仅通过构造参数指定 dbPath）
   */
  async connect(_config?: Record<string, unknown>): Promise<void> {
    this.db = new LocalDb(this.dbPath)
  }

  /** 断开连接并释放数据库资源。 */
  async disconnect(): Promise<void> {
    this.db?.close()
    this.db = null
  }

  /**
   * 获取数据库中全部可查询的标的。
   *
   * 从 `kline_crypto` 和 `kline_a` 表收集去重标的。
   *
   * @returns 标的描述符数组
   */
  async availableSymbols(): Promise<SymbolDescriptor[]> {
    this.ensureConnected()
    const crypto = await this.db!.query<{ exchange: string; symbol: string }>(
      `SELECT DISTINCT exchange, symbol FROM kline_crypto`,
    )
    const aStock = await this.db!.query<{ instrument_id: string }>(
      `SELECT DISTINCT instrument_id FROM kline_a`,
    )
    return [
      ...crypto.map(r => ({ exchange: r.exchange, base: r.symbol })),
      ...aStock.map(r => ({ exchange: 'TICKFLOW', base: r.instrument_id })),
    ]
  }

  /**
   * 查询历史 K 线数据。
   *
   * @param query - 历史数据查询参数，需指定 `type: 'candle'`
   * @returns 匹配的市场数据事件数组
   *
   * @throws 当 `query.type` 不是 `'candle'` 时抛出错误
   */
  async fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]> {
    this.ensureConnected()
    if (query.type !== 'candle') {
      throw new Error(`不支持的数据类型: ${query.type}`)
    }

    const { symbol, from, to, interval } = query

    const exchange = symbol.includes(':') ? symbol.split(':')[0] : ''
    const pureSymbol = symbol.includes(':') ? symbol.split(':')[1] : symbol

    if (exchange === 'TICKFLOW') {
      return this.queryAKline(exchange, pureSymbol, interval, from, to)
    }
    return this.queryCrypto(exchange || 'OKX', pureSymbol, interval, from, to)
  }

  /**
   * 从 `kline_crypto` 表查询加密货币 K 线。
   */
  private async queryCrypto(
    exchange: string,
    symbol: string,
    intervalVal: Interval,
    from: number,
    to: number,
  ): Promise<MarketDataEvent[]> {
    const rows = await this.db!.query<CryptoRow>(
      `SELECT timestamp_start, "interval", open, high, low, close, volume
       FROM kline_crypto
       WHERE exchange = $1 AND symbol = $2 AND "interval" = $3
         AND timestamp_start >= $4 AND timestamp_start < $5
       ORDER BY timestamp_start`,
      exchange, symbol, intervalVal, from, to,
    )

    return rows.map(r => ({
      type: 'candle' as const,
      meta: {
        source: this.id,
        symbol: `${exchange}:${symbol}`,
        timestamp: r.timestamp_start,
        receivedAt: Date.now(),
      },
      payload: {
        interval: r.interval as Interval,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
        volume: r.volume,
      } as Candle,
    }))
  }

  /**
   * 从 `kline_a` 表查询 A 股 K 线。
   */
  private async queryAKline(
    exchange: string,
    symbol: string,
    intervalVal: Interval,
    from: number,
    to: number,
  ): Promise<MarketDataEvent[]> {
    const fromDate = new Date(from).toISOString().slice(0, 10)
    const toDate = new Date(to).toISOString().slice(0, 10)

    const rows = await this.db!.query<AStockRow>(
      `SELECT date_closed, "interval", open, high, low, close, volume
       FROM kline_a
       WHERE instrument_id = $1 AND "interval" = $2
         AND date_closed >= $3 AND date_closed < $4
       ORDER BY date_closed`,
      symbol, intervalVal, fromDate, toDate,
    )

    return rows.map(r => ({
      type: 'candle' as const,
      meta: {
        source: this.id,
        symbol: `${exchange}:${symbol}`,
        timestamp: new Date(r.date_closed).getTime(),
        receivedAt: Date.now(),
      },
      payload: {
        interval: r.interval as Interval,
        open: r.open,
        high: r.high,
        low: r.low,
        close: r.close,
        volume: r.volume,
      } as Candle,
    }))
  }

  /**
   * 实时订阅（本插件不支持）。
   *
   * @throws 始终抛出错误，提示本地数据源不支持实时订阅
   */
  subscribe(_symbol: string): Observable<MarketDataEvent> {
    throw new Error('本地数据源不支持实时订阅')
  }

  /** 取消订阅（本插件不支持实时订阅，因此为空操作）。 */
  unsubscribe(_symbol: string): void {
    // no-op
  }

  private ensureConnected(): void {
    if (!this.db) throw new Error('未连接数据库，请先调用 connect()')
  }
}
