/**
 * live-trading 服务的 TypeScript 类型定义。
 *
 * 这些类型镜像 `trading-engine.proto` 的消息定义，作为 TS 侧的手写契约。
 * 当 Phase 3 启用 buf + ts-proto 自动生成后，本文件将被生成的类型替代。
 *
 * @see {@link ../../../trading-engine/core/proto/trading-engine.proto}
 */

// ── 枚举（与 proto 数值对齐） ──

export enum OrderSide {
  BUY = 1,
  SELL = 2,
}

export enum OrderType {
  MARKET = 1,
  LIMIT = 2,
  STOP_MARKET = 3,
  STOP_LIMIT = 4,
}

export enum OrderStatus {
  PENDING = 1,
  SUBMITTED = 2,
  PARTIAL_FILL = 3,
  FILLED = 4,
  REJECTED = 5,
  CANCELLED = 6,
  EXPIRED = 7,
}

export enum MarketType {
  CRYPTO = 1,
  A_STOCK = 2,
  FOREX = 3,
  FUTURES = 4,
}

// ── 请求/响应消息 ──

export interface ExecuteOrderParams {
  exchange: string
  symbol: string
  side: OrderSide
  orderType: OrderType
  /** Decimal 序列化为字符串 */
  quantity: string
  /** 市价单不传 */
  price?: string
  /** 客户端幂等键（UUID v4） */
  clientOrderId: string
}

export interface OrderReply {
  orderId: string
  clientOrderId: string
  exchangeOrderId: string
  status: OrderStatus
  filledQty: string
  avgPrice: string
  createdAt: number // Unix ms
}

export interface CancelOrderParams {
  orderId: string
  exchange: string
}

export interface CancelReply {
  success: boolean
  exchangeOrderId: string
}

export interface GetOrderParams {
  orderId: string
}

export interface GetPositionsParams {
  exchange: string
  symbols: string[] // 空数组 = 查询所有
}

export interface PositionInfo {
  symbol: string
  quantity: string
  avgEntryPrice: string
  currentPrice: string
  unrealizedPnl: string
  margin: string
}

export interface PositionsReply {
  positions: PositionInfo[]
}

export interface GetAccountParams {
  exchange: string
}

export interface AccountReply {
  totalEquity: string
  cashBalance: string
  frozen: string
  marginUsed: string
  marginAvailable: string
}

// ── gRPC 方法名（用于拦截器标签） ──

// ── GetFills ──

export interface GetFillsParams {
  exchange: string
  instType?: string
  begin?: number
  end?: number
  limit?: number
}

export interface FillInfo {
  instId: string
  tradeId: string
  orderId: string
  side: string
  fillPx: string
  fillQty: string
  fillTime: number
  fee: string
  feeCcy: string
  pnl: string
  posSide: string
}

export interface FillsReply {
  fills: FillInfo[]
}

// ── GetOrdersHistory ──

export interface GetOrdersHistoryParams {
  exchange: string
  instType?: string
  state?: string
  begin?: number
  end?: number
  limit?: number
}

export interface OrderHistoryInfo {
  instId: string
  orderId: string
  side: string
  posSide: string
  orderType: string
  sz: string
  fillSz: string
  avgPx: string
  state: string
  cTime: number
  uTime: number
  pnl: string
  fillFee: string
  fillFeeCcy: string
  /** 委托价（限价单专有），OKX `px` 字段。 */
  px: string
  /** 订单类别，OKX `category` 字段，如 `normal` / `twap` / `adl` / `mmp`。 */
  category: string
  /** 杠杆倍数，OKX `lever` 字段（字符串）。 */
  lever: string
  /** 交易所，固定为 `OKX`。 */
  exchange: string
}

export interface OrdersHistoryReply {
  orders: OrderHistoryInfo[]
}

// ── gRPC 方法名（用于拦截器标签） ──

export const GrpcMethodLabels: Record<string, string> = {
  ExecuteOrder: 'ExecuteOrder',
  CancelOrder: 'CancelOrder',
  GetOrder: 'GetOrder',
  GetPositions: 'GetPositions',
  GetAccount: 'GetAccount',
  GetFills: 'GetFills',
  GetOrdersHistory: 'GetOrdersHistory',
}
