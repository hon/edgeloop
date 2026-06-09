import Database from 'duckdb'

/**
 * 加密货币 K 线数据行结构。
 *
 * 对应 `kline_crypto` 表的一行，包含交易所、交易对、周期和 OHLCV 等字段。
 */
export interface CryptoKlineRow {
  exchange: string
  symbol: string
  interval: string
  timestampStart: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  quoteVolume: number
  tradesCount: number
  takerBuyVolume: number
  takerBuyQuote: number
  openInterest: number
  isComplete: boolean
}

/**
 * A 股 K 线数据行结构。
 */
export interface AKlineRow {
  instrumentId: string
  interval: string
  dateClosed: string
  open: number
  high: number
  low: number
  close: number
  volume: number
  amount: number
  adjustFlag: string
  changeRatio: number | null
  turnoverRate: number | null
  tradeDays: number | null
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS kline_crypto (
    exchange         VARCHAR NOT NULL,
    symbol           VARCHAR NOT NULL,
    "interval"       VARCHAR NOT NULL,
    timestamp_start  BIGINT  NOT NULL,
    open             DOUBLE  NOT NULL,
    high             DOUBLE  NOT NULL,
    low              DOUBLE  NOT NULL,
    close            DOUBLE  NOT NULL,
    volume           DOUBLE  NOT NULL,
    quote_volume     DOUBLE  DEFAULT 0,
    trades_count     BIGINT  DEFAULT 0,
    taker_buy_volume DOUBLE  DEFAULT 0,
    taker_buy_quote  DOUBLE  DEFAULT 0,
    open_interest    DOUBLE  DEFAULT 0,
    is_complete      BOOLEAN DEFAULT TRUE,
    fetched_at       TIMESTAMP DEFAULT now(),
    UNIQUE (exchange, symbol, "interval", timestamp_start)
);

CREATE TABLE IF NOT EXISTS kline_a (
    instrument_id   VARCHAR      NOT NULL,
    "interval"      VARCHAR      NOT NULL,
    date_closed     DATE         NOT NULL,
    open            DECIMAL(20,4) NOT NULL,
    high            DECIMAL(20,4) NOT NULL,
    low             DECIMAL(20,4) NOT NULL,
    close           DECIMAL(20,4) NOT NULL,
    volume          BIGINT       NOT NULL,
    amount          DECIMAL(28,4) DEFAULT 0,
    adjust_flag     VARCHAR      NOT NULL DEFAULT 'none',
    change_ratio    DECIMAL(12,4),
    turnover_rate   DECIMAL(12,4),
    trade_days      BIGINT,
    fetched_at      TIMESTAMP    DEFAULT now(),
    UNIQUE (instrument_id, "interval", date_closed, adjust_flag)
);

CREATE TABLE IF NOT EXISTS adjust_factor_a (
    instrument_id VARCHAR       NOT NULL,
    date          DATE          NOT NULL,
    adj_factor    DECIMAL(20,8) NOT NULL,
    UNIQUE (instrument_id, date)
);

CREATE TABLE IF NOT EXISTS stock_info (
    instrument_id VARCHAR PRIMARY KEY,
    stock_name    VARCHAR,
    list_date     DATE,
    delist_date   DATE,
    market        VARCHAR,
    industry      VARCHAR,
    status        VARCHAR
);
`

/**
 * DuckDB 数据库写入器。
 */
export class DuckDBWriter {
  private db: Database.Database
  private conn: Database.Connection

  constructor(dbPath: string) {
    this.db = new Database.Database(dbPath)
    this.conn = this.db.connect()
  }

  /** 初始化表结构 */
  async initialize(): Promise<void> {
    const statements = SCHEMA_SQL.split(';').filter(s => s.trim())
    for (const stmt of statements) {
      await this.runRaw(stmt + ';')
    }
  }

  /** 批量插入 kline_crypto */
  async insertCrypto(rows: CryptoKlineRow[]): Promise<void> {
    if (rows.length === 0) return
    const placeholders = rows.map(() =>
      `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).join(',\n')

    const sql = `
      INSERT OR IGNORE INTO kline_crypto
        (exchange, symbol, "interval", timestamp_start,
         open, high, low, close, volume,
         quote_volume, trades_count, taker_buy_volume, taker_buy_quote,
         open_interest, is_complete)
      VALUES ${placeholders}
    `
    const flat = rows.flatMap(r => [
      r.exchange, r.symbol, r.interval, r.timestampStart,
      r.open, r.high, r.low, r.close, r.volume,
      r.quoteVolume, r.tradesCount, r.takerBuyVolume, r.takerBuyQuote,
      r.openInterest, r.isComplete,
    ])
    await this.runRaw(sql, ...flat)
  }

  /** 批量插入 kline_a */
  async insertAStock(rows: AKlineRow[]): Promise<void> {
    if (rows.length === 0) return
    const placeholders = rows.map(() =>
      `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).join(',\n')

    const sql = `
      INSERT OR IGNORE INTO kline_a
        (instrument_id, "interval", date_closed,
         open, high, low, close, volume, amount,
         adjust_flag, change_ratio, turnover_rate, trade_days)
      VALUES ${placeholders}
    `
    const flat = rows.flatMap(r => [
      r.instrumentId, r.interval, r.dateClosed,
      r.open, r.high, r.low, r.close, r.volume, r.amount,
      r.adjustFlag, r.changeRatio, r.turnoverRate, r.tradeDays,
    ])
    await this.runRaw(sql, ...flat)
  }

  /** 执行查询 */
  async query<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    return new Promise((resolve, reject) => {
      if (params.length > 0) {
        this.conn.prepare(sql).all(...params, (err: Error | null, rows: T[]) => {
          if (err) reject(err)
          else resolve(rows)
        })
      } else {
        this.conn.all(sql, (err: Error | null, rows: T[]) => {
          if (err) reject(err)
          else resolve(rows)
        })
      }
    })
  }

  /** 内部：执行 SQL 语句 */
  private async runRaw(sql: string, ...params: unknown[]): Promise<void> {
    return new Promise((resolve, reject) => {
      if (params.length > 0) {
        this.conn.run(sql, ...params, (err: Error | null) => {
          if (err) reject(err)
          else resolve()
        })
      } else {
        this.conn.run(sql, (err: Error | null) => {
          if (err) reject(err)
          else resolve()
        })
      }
    })
  }

  close(): void {
    this.conn.close()
    this.db.close()
  }
}
