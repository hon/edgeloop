import Database from 'duckdb'
import { SCHEMA_SQL, type CryptoKlineRow, type AKlineRow } from './schema'

// 重新导出类型以保持向后兼容（已在 schema.ts 中定义为权威来源）
export type { CryptoKlineRow, AKlineRow }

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
    for (let i = 0; i < rows.length; i += DuckDBWriter.BATCH_SIZE) {
      const chunk = rows.slice(i, i + DuckDBWriter.BATCH_SIZE)
      const placeholders = chunk.map(() =>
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
      const flat = chunk.flatMap(r => [
        r.exchange, r.symbol, r.interval, r.timestampStart,
        r.open, r.high, r.low, r.close, r.volume,
        r.quoteVolume, r.tradesCount, r.takerBuyVolume, r.takerBuyQuote,
        r.openInterest, r.isComplete,
      ])
      await this.runRaw(sql, ...flat)
    }
  }

  /** 单次最大批量插入行数（防止 DuckDB 栈溢出） */
  private static readonly BATCH_SIZE = 500

  /** 批量插入 kline_a */
  async insertAStock(rows: AKlineRow[]): Promise<void> {
    if (rows.length === 0) return
    for (let i = 0; i < rows.length; i += DuckDBWriter.BATCH_SIZE) {
      const chunk = rows.slice(i, i + DuckDBWriter.BATCH_SIZE)
      const placeholders = chunk.map(() =>
        `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).join(',\n')

      const sql = `
        INSERT OR IGNORE INTO kline_a
          (instrument_id, data_source, "interval", date_closed,
           open, high, low, close, volume, amount,
           adjust_flag, change_ratio, turnover_rate, trade_days)
        VALUES ${placeholders}
      `
      const flat = chunk.flatMap(r => [
        r.instrumentId, r.dataSource, r.interval, r.dateClosed,
        r.open, r.high, r.low, r.close, r.volume, r.amount,
        r.adjustFlag, r.changeRatio, r.turnoverRate, r.tradeDays,
      ])
      await this.runRaw(sql, ...flat)
    }
  }

  /** 执行查询 */
  async query<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    return new Promise((resolve, reject) => {
      if (params.length > 0) {
        this.conn.prepare(sql).all(...params, (err: Error | null, rows: unknown) => {
          if (err) reject(err)
          else resolve(rows as T[])
        })
      } else {
        this.conn.all(sql, (err: Error | null, rows: unknown) => {
          if (err) reject(err)
          else resolve(rows as T[])
        })
      }
    })
  }

  /** 内部：执行 SQL 语句 */
  private async runRaw(sql: string, ...params: unknown[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const cb = (err: Error | null) => {
        if (err) reject(err)
        else resolve()
      }
      if (params.length > 0) {
        (this.conn.run as any)(sql, ...params, cb)
      } else {
        (this.conn.run as any)(sql, cb)
      }
    })
  }

  close(): void {
    this.conn.close()
    this.db.close()
  }
}
