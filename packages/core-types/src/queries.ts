import type { Interval } from './interval'

/** 历史数据查询的基础参数（时间范围 + 标的） */
export interface BaseQuery {
  /** 交易对字符串 */
  symbol: string
  /** 起始时间（Unix 毫秒时间戳，含该时间点） */
  from: number
  /** 结束时间（Unix 毫秒时间戳，含该时间点） */
  to: number
}

/**
 * 历史数据查询的联合类型。
 *
 * 根据 `type` 区分查询的数据类型，不同数据类型有对应的附加参数。
 *
 * @example
 * ```ts
 * const query: HistoricalQuery = {
 *   type: 'candle',
 *   symbol: 'OKX:BTC-USDT',
 *   interval: interval('1h'),
 *   from: 1700000000000,
 *   to: 1700086400000,
 * }
 * ```
 */
export type HistoricalQuery =
  | (BaseQuery & { type: 'candle'; interval: Interval })
  | (BaseQuery & { type: 'trade'; side?: 'buy' | 'sell' })
  | (BaseQuery & { type: 'quote' })
  | (BaseQuery & { type: 'orderbook'; level?: 1 | 2 | 3 })
