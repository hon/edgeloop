import type { EventMeta } from './meta'
import type { Candle, Trade, Quote, OrderBook } from './payloads'

export type MarketDataEvent =
  | { type: 'candle'; meta: EventMeta; payload: Candle }
  | { type: 'trade'; meta: EventMeta; payload: Trade }
  | { type: 'quote'; meta: EventMeta; payload: Quote }
  | { type: 'orderbook'; meta: EventMeta; payload: OrderBook }
