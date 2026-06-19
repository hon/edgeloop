/**
 * 市场数据层的共享类型定义。
 *
 * QueryOptions 和 SyncStatus 被 LocalDataStore（已废弃）和 PgDataStore 共用。
 */
import type { Interval } from '@hon/trading-agents-types'

/** 本地数据查询选项 */
export interface QueryOptions {
  /** 完整交易对字符串，如 'PYTDX:600519' */
  symbol: string
  /** K 线周期 */
  interval: Interval
  /** 起始时间戳（Unix ms，包含） */
  from: number
  /** 结束时间戳（Unix ms，不包含） */
  to: number
  /** 可选：按数据源过滤 */
  dataSource?: string
}

/** 同步状态条目 */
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
