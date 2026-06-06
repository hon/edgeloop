import type { Interval } from './interval'

export interface BaseQuery {
  symbol: string
  from: number
  to: number
}

export type HistoricalQuery =
  | BaseQuery & { type: 'candle'; interval: Interval }
  | BaseQuery & { type: 'trade'; side?: 'buy' | 'sell' }
  | BaseQuery & { type: 'quote' }
  | BaseQuery & { type: 'orderbook'; level?: 1 | 2 | 3 }
