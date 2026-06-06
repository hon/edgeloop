import type { EventMeta } from './meta'
import type { Candle, OrderBook, Quote, Trade } from './payloads'

/**
 * 市场数据事件的联合类型。
 *
 * 所有事件均包含 `type`（数据类型）、`meta`（元信息）、`payload`（数据负载）三部分。
 * 使用 discriminated union 设计，方便 TypeScript 类型收窄。
 *
 * @example
 * ```ts
 * function handleEvent(event: MarketDataEvent) {
 *   switch (event.type) {
 *     case 'candle':    // event.payload 收窄为 Candle
 *     case 'trade':     // event.payload 收窄为 Trade
 *     case 'quote':     // event.payload 收窄为 Quote
 *     case 'orderbook': // event.payload 收窄为 OrderBook
 *   }
 * }
 * ```
 */
export type MarketDataEvent =
  | { type: 'candle'; meta: EventMeta; payload: Candle }
  | { type: 'trade'; meta: EventMeta; payload: Trade }
  | { type: 'quote'; meta: EventMeta; payload: Quote }
  | { type: 'orderbook'; meta: EventMeta; payload: OrderBook }
