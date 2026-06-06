import type { Interval } from './interval'

/** K 线数据（OHLCV） */
export interface Candle {
  /** K 线周期 */
  interval: Interval
  /** 开盘价 */
  open: number
  /** 最高价 */
  high: number
  /** 最低价 */
  low: number
  /** 收盘价 */
  close: number
  /** 成交量 */
  volume: number
  /** 成交笔数（可选，部分数据源提供） */
  trades?: number
}

/** 逐笔成交数据 */
export interface Trade {
  /** 成交价格 */
  price: number
  /** 成交数量 */
  size: number
  /** 成交方向 */
  side: 'buy' | 'sell' | 'unknown'
  /** 交易所成交 ID */
  tradeId: string
}

/** 最优买卖报价（Top-of-Book） */
export interface Quote {
  /** 买一价 */
  bidPrice: number
  /** 买一量 */
  bidSize: number
  /** 卖一价 */
  askPrice: number
  /** 卖一量 */
  askSize: number
}

/** 订单簿单档条目 */
export interface OrderBookEntry {
  /** 价格 */
  price: number
  /** 数量 */
  size: number
  /** 挂单数量（可选，部分数据源提供） */
  orderCount?: number
}

/** 订单簿快照 */
export interface OrderBook {
  /** 买单队列（按价格降序） */
  bids: OrderBookEntry[]
  /** 卖单队列（按价格升序） */
  asks: OrderBookEntry[]
  /** 订单簿深度等级：L1=最优报价, L2=价位队列, L3=全量订单 */
  level: 1 | 2 | 3
}
