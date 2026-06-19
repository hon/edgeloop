import Database from 'duckdb'
import { SCHEMA_SQL, parseExpectedSchema, type CryptoKlineRow, type AKlineRow } from './schema'
import type { DbWriter } from './types'
import type {
  AdjustFactorRow,
  StockInfoRow,
  PytdxFinancialRow,
  PytdxXdxrRow,
  PytdxCategoryRow,
} from './types'

// 重新导出类型以保持向后兼容（已在 schema.ts 中定义为权威来源）
export type { CryptoKlineRow, AKlineRow }

/**
 * DuckDB 数据库写入器。
 */
export class DuckDBWriter implements DbWriter {
  private db: Database.Database
  private conn: Database.Connection
  /** 写互斥锁：序列化并发写入，避免 DuckDB 单连接 commit 冲突 */
  private writeLock: Promise<void> = Promise.resolve()

  constructor(dbPath: string) {
    this.db = new Database.Database(dbPath)
    this.conn = this.db.connect()
  }

  /**
   * 获取写锁，返回释放函数。
   *
   * 使用 Promise 链实现互斥：每个调用者等待前一个写入完成，
   * 确保同一时刻只有一个写操作在执行。
   */
  private async acquireWriteLock(): Promise<() => void> {
    let release: () => void
    const next = new Promise<void>(resolve => { release = resolve })
    const prev = this.writeLock
    this.writeLock = prev.then(() => next)
    await prev
    return release!
  }

  /** 初始化表结构（含自动迁移） */
  async initialize(): Promise<void> {
    const statements = SCHEMA_SQL.split(';').filter(s => s.trim())
    for (const stmt of statements) {
      await this.runRaw(stmt + ';')
    }
    await this.migrateSchema()
  }

  /**
   * 逐行插入 crypto K 线，遇到 UNIQUE 冲突静默跳过。
   *
   * 使用逐行 INSERT（非批量 INSERT OR IGNORE）以避免 DuckDB 将
   * 批量 INSERT OR IGNORE + UNIQUE 约束优化为内部 MERGE 计划。
   * 该计划在大量数据下会触发 ART 索引已知 Bug（node without metadata、
   * Invalid bitmask for FixedSizeAllocator），导致数据库永久损坏。
   *
   * @see {@link https://github.com/duckdb/duckdb/issues/18505 | DuckDB#18505}
   */
  async insertCrypto(rows: CryptoKlineRow[]): Promise<void> {
    if (rows.length === 0) return
    const release = await this.acquireWriteLock()
    try {
      for (const row of rows) {
        try {
          await this.runRaw(
            `INSERT INTO kline_crypto
              (exchange, symbol, "interval", timestamp_start,
               open, high, low, close, volume,
               quote_volume, trades_count, taker_buy_volume, taker_buy_quote,
               open_interest, is_complete)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            row.exchange, row.symbol, row.interval, row.timestampStart,
            row.open, row.high, row.low, row.close, row.volume,
            row.quoteVolume, row.tradesCount, row.takerBuyVolume, row.takerBuyQuote,
            row.openInterest, row.isComplete,
          )
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          if (/duplicate|unique|constraint/i.test(msg)) {
            continue
          }
          throw err
        }
      }
    } finally {
      release()
    }
  }

  /**
   * 逐行插入 A 股 K 线，遇到 UNIQUE 冲突静默跳过。
   *
   * 使用逐行 INSERT（非批量 INSERT OR IGNORE）以避免 DuckDB 将
   * 批量 INSERT OR IGNORE + UNIQUE 约束优化为内部 MERGE 计划。
   * 该计划在大量数据下会触发 ART 索引已知 Bug（node without metadata、
   * Invalid bitmask for FixedSizeAllocator），导致数据库永久损坏。
   *
   * @see {@link https://github.com/duckdb/duckdb/issues/18505 | DuckDB#18505}
   */
  async insertAStock(rows: AKlineRow[]): Promise<void> {
    if (rows.length === 0) return
    const release = await this.acquireWriteLock()
    try {
      for (const row of rows) {
        try {
          await this.runRaw(
            `INSERT INTO kline_a
              (instrument_id, data_source, "interval", date_closed,
               open, high, low, close, volume, amount,
               adjust_flag, change_ratio, turnover_rate, trade_days)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            row.instrumentId, row.dataSource, row.interval, row.dateClosed,
            row.open, row.high, row.low, row.close, row.volume, row.amount,
            row.adjustFlag, row.changeRatio, row.turnoverRate, row.tradeDays,
          )
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          if (/duplicate|unique|constraint/i.test(msg)) {
            continue
          }
          throw err
        }
      }
    } finally {
      release()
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

  async close(): Promise<void> {
    this.conn.close()
    this.db.close()
  }

  /**
   * 批量插入复权因子。
   *
   * @param rows - 复权因子行数组
   */
  async insertAdjustFactor(rows: AdjustFactorRow[]): Promise<void> {
    if (rows.length === 0) return
    const release = await this.acquireWriteLock()
    try {
      for (const row of rows) {
        try {
          await this.runRaw(
            `INSERT INTO adjust_factor_a
              (instrument_id, data_source, date, adj_factor)
             VALUES (?, ?, ?, ?)`,
            row.instrumentId, row.dataSource, row.date, row.adjFactor,
          )
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          if (/duplicate|unique|constraint/i.test(msg)) continue
          throw err
        }
      }
    } finally {
      release()
    }
  }

  /**
   * 批量插入股票基本信息。
   *
   * @param rows - 股票信息行数组
   */
  async insertStockInfo(rows: StockInfoRow[]): Promise<void> {
    if (rows.length === 0) return
    const release = await this.acquireWriteLock()
    try {
      for (const row of rows) {
        try {
          await this.runRaw(
            `INSERT INTO stock_info
              (instrument_id, data_source, stock_name,
               list_date, delist_date, market, industry, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            row.instrumentId, row.dataSource, row.stockName,
            row.listDate, row.delistDate, row.market, row.industry, row.status,
          )
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          if (/duplicate|unique|constraint/i.test(msg)) continue
          throw err
        }
      }
    } finally {
      release()
    }
  }

  /**
   * 批量插入财务数据。
   *
   * @param rows - 财务数据行数组
   */
  async insertPytdxFinancial(rows: PytdxFinancialRow[]): Promise<void> {
    if (rows.length === 0) return
    const release = await this.acquireWriteLock()
    try {
      for (const row of rows) {
        try {
          await this.runRaw(
            `INSERT INTO pytdx_financial
              (instrument_id, data_source, report_date,
               eps, roe, profit_yoy, gross_margin, debt_ratio)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            row.instrumentId, row.dataSource, row.reportDate,
            row.eps, row.roe, row.profitYoy, row.grossMargin, row.debtRatio,
          )
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          if (/duplicate|unique|constraint/i.test(msg)) continue
          throw err
        }
      }
    } finally {
      release()
    }
  }

  /**
   * 批量插入除权除息数据。
   *
   * @param rows - 除权除息行数组
   */
  async insertPytdxXdxr(rows: PytdxXdxrRow[]): Promise<void> {
    if (rows.length === 0) return
    const release = await this.acquireWriteLock()
    try {
      for (const row of rows) {
        try {
          await this.runRaw(
            `INSERT INTO pytdx_xdxr
              (instrument_id, data_source, ex_date,
               category, fenghong_before, fenghong_after)
             VALUES (?, ?, ?, ?, ?, ?)`,
            row.instrumentId, row.dataSource, row.exDate,
            row.category, row.fenghongBefore, row.fenghongAfter,
          )
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          if (/duplicate|unique|constraint/i.test(msg)) continue
          throw err
        }
      }
    } finally {
      release()
    }
  }

  /**
   * 批量插入行业分类数据。
   *
   * @param rows - 行业分类行数组
   */
  async insertPytdxCategory(rows: PytdxCategoryRow[]): Promise<void> {
    if (rows.length === 0) return
    const release = await this.acquireWriteLock()
    try {
      for (const row of rows) {
        try {
          await this.runRaw(
            `INSERT INTO pytdx_category
              (instrument_id, data_source, category_name, category_type)
             VALUES (?, ?, ?, ?)`,
            row.instrumentId, row.dataSource, row.categoryName, row.categoryType,
          )
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          if (/duplicate|unique|constraint/i.test(msg)) continue
          throw err
        }
      }
    } finally {
      release()
    }
  }

  // ─── Schema 迁移 ────────────────────────────────────────

  /** 获取数据库中指定表的实际列名集合 */
  private async getTableColumns(tableName: string): Promise<Set<string>> {
    const rows = await this.query<{ name: string }>(
      `SELECT name FROM pragma_table_info('${tableName}')`,
    )
    return new Set(rows.map(r => r.name))
  }

  /**
   * 从 SCHEMA_SQL 中提取指定列在指定表中的类型名。
   * 如 `data_source VARCHAR NOT NULL DEFAULT 'TICKFLOW'` → `VARCHAR`
   */
  private extractColumnType(tableName: string, columnName: string): string | null {
    const tableRegex = new RegExp(
      `CREATE TABLE IF NOT EXISTS ${tableName}\\s*\\(([\\s\\S]*?)\\);`, 'i',
    )
    const match = SCHEMA_SQL.match(tableRegex)
    if (!match) return null

    const body = match[1]
    const lineRegex = new RegExp(
      `^\\s*${columnName}\\s+(\\w+(?:\\(\\d+(?:,\\d+)?\\))?)`, 'im',
    )
    const colMatch = body.match(lineRegex)
    return colMatch ? colMatch[1] : null
  }

  /**
   * 迁移数据库表结构，使其与 schema.ts 定义对齐。
   *
   * 自动补充缺失列和唯一索引/约束，保证幂等。
   */
  private async migrateSchema(): Promise<void> {
    const expected = parseExpectedSchema(SCHEMA_SQL)

    for (const [tableName, def] of expected) {
      const actualCols = await this.getTableColumns(tableName)

      // 补充缺失列（DuckDB 不支持带约束的 ADD COLUMN，故只加类型）
      for (const col of def.columns) {
        if (!actualCols.has(col)) {
          const colType = this.extractColumnType(tableName, col)
          if (colType) {
            console.log(`[migrate] ${tableName}: 补充缺失列 ${col} ${colType}`)
            await this.runRaw(`ALTER TABLE ${tableName} ADD COLUMN ${col} ${colType}`)
          } else {
            console.warn(`[migrate] ${tableName}: 无法解析列 ${col} 的类型，跳过`)
          }
        }
      }

      // 补充缺失唯一索引（DuckDB 的 IF NOT EXISTS 保证幂等性）
      for (const constraint of def.uniqueConstraints) {
        try {
          await this.runRaw(constraint.sql)
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err)
          // 唯一索引创建失败可能是数据重复，先清理再重试
          if (msg.includes('duplicate')) {
            console.warn(`[migrate] ${tableName}: 检测到重复数据，执行去重后重试`)
            await this.deduplicateTable(tableName, constraint)
            await this.runRaw(constraint.sql)
          } else {
            // 其他错误（如索引已存在）可以安全忽略
            if (!msg.includes('already exists')) {
              throw err
            }
          }
        }
      }
    }
  }

  /**
   * 对指定表执行去重：每组唯一键只保留创建时间最新的一行。
   * 使用 SQL 的 rowid + 窗口函数实现。
   */
  private async deduplicateTable(
    tableName: string,
    constraint: { name: string; sql: string },
  ): Promise<void> {
    // 从 CREATE UNIQUE INDEX SQL 中提取约束列
    // 格式: CREATE UNIQUE INDEX IF NOT EXISTS uk_xxx ON tableName (col1, col2, ...)
    const colMatch = constraint.sql.match(/ON\s+\w+\s+\(([^)]+)\)/)
    if (!colMatch) {
      throw new Error(`[migrate] 无法从约束 SQL 解析列名: ${constraint.sql}`)
    }
    const cols = colMatch[1].split(',').map(c => c.trim().replace(/^"|"$/g, ''))
    const groupBy = cols.join(', ')
    const orderCol = cols.includes('fetched_at') ? 'fetched_at' : 'rowid'

    await this.runRaw(`
      DELETE FROM ${tableName}
      WHERE rowid NOT IN (
        SELECT rowid FROM (
          SELECT rowid, ROW_NUMBER() OVER (
            PARTITION BY ${groupBy} ORDER BY ${orderCol} DESC
          ) AS rn
          FROM ${tableName}
        ) WHERE rn = 1
      )
    `)
    console.log(`[migrate] ${tableName}: 去重完成`)
  }
}
