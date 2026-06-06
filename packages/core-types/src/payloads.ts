import type { Interval } from './interval'

export interface Candle {
  interval: Interval
  open: number
  high: number
  low: number
  close: number
  volume: number
  trades?: number
}

export interface Trade {
  price: number
  size: number
  side: 'buy' | 'sell' | 'unknown'
  tradeId: string
}

export interface Quote {
  bidPrice: number
  bidSize: number
  askPrice: number
  askSize: number
}

export interface OrderBookEntry {
  price: number
  size: number
  orderCount?: number
}

export interface OrderBook {
  bids: OrderBookEntry[]
  asks: OrderBookEntry[]
  level: 1 | 2 | 3
}
