/**
 * 数据库实例管理模块。
 *
 * 提供模块级数据库单例，供路由和服务共享使用，
 * 避免 index.ts 与 routes/ 之间的循环依赖。
 */
import type { DbWriter } from '@hon/edgeloop-market-data-sync'
import { Writer } from '@hon/edgeloop-market-data-sync'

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
 * 检查当前数据库实例是否为 Writer。
 * @returns true 如果当前实例是 Writer
 */
export function isDbWriter(): boolean {
  return db instanceof Writer
}

/**
 * 获取 Writer 的 sql 连接（仅在实例为 Writer 时可用）。
 * @returns postgres.js sql 模板标签函数，或 undefined
 */
export function getDbSql(): ReturnType<Writer['getSql']> | undefined {
  if (db instanceof Writer) {
    return db.getSql()
  }
  return undefined
}
