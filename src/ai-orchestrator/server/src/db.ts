/**
 * 数据库实例管理模块。
 *
 * 提供模块级数据库单例，供路由和服务共享使用，
 * 避免 index.ts 与 routes/ 之间的循环依赖。
 */
import type { DbWriter } from '@hon/edgeloop/market-data-sync'
import { PgWriter } from '@hon/edgeloop/market-data-sync'

/**
 * 模块级数据库实例，在 initDB() 中初始化后设置。
 */
let db: DbWriter | undefined

/**
 * 获取当前数据库实例。
 * @returns DbWriter 实例，未初始化时为 undefined
 */
export function getDb(): DbWriter | undefined {
  return db
}

/**
 * 设置当前数据库实例。
 * @param instance - DbWriter 实例
 */
export function setDb(instance: DbWriter): void {
  db = instance
}

/**
 * 检查当前数据库实例是否为 PgWriter。
 * @returns true 如果当前实例是 PgWriter
 */
export function isPgWriter(): boolean {
  return db instanceof PgWriter
}

/**
 * 获取 PgWriter 的 sql 连接（仅在实例为 PgWriter 时可用）。
 * @returns postgres.js sql 模板标签函数，或 undefined
 */
export function getPgSql(): ReturnType<PgWriter['getSql']> | undefined {
  if (db instanceof PgWriter) {
    return db.getSql()
  }
  return undefined
}
