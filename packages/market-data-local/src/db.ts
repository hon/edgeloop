import Database from 'duckdb'

/**
 * DuckDB 连接管理器。
 *
 * 封装 DuckDB 的连接生命周期与查询执行，供 {@link LocalDataSourcePlugin} 读取本地 K 线数据。
 *
 * @example
 * ```ts
 * const db = new LocalDb('data/market-data-sync/kline.db')
 * await db.query('SELECT * FROM kline_crypto LIMIT 10')
 * db.close()
 * ```
 */
export class LocalDb {
  private db: Database.Database
  private conn: Database.Connection

  /**
   * @param dbPath - DuckDB 数据库文件路径
   */
  constructor(dbPath: string) {
    this.db = new Database.Database(dbPath)
    this.conn = this.db.connect()
  }

  /**
   * 执行 SQL 查询并返回结果数组。
   *
   * @typeParam T - 结果行数据类型
   * @param sql    - SQL 查询语句
   * @param params - 查询参数（可选），传入时使用 prepared statement
   * @returns 查询结果行数组
   *
   * @throws 查询执行失败时抛出错误
   */
  async query<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
    return new Promise((resolve, reject) => {
      if (params.length > 0) {
        (this.conn.prepare(sql).all as any)(...params, (err: Error | null, rows: unknown) => {
          if (err) reject(err)
          else resolve(rows as T[])
        })
      } else {
        (this.conn.all as any)(sql, (err: Error | null, rows: unknown) => {
          if (err) reject(err)
          else resolve(rows as T[])
        })
      }
    })
  }

  /** 关闭数据库连接，释放资源。 */
  close(): void {
    this.conn.close()
    this.db.close()
  }
}
