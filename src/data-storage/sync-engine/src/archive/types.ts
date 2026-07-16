/**
 * archive 模块内部类型定义。
 *
 * 这些类型镜像 `trading-engine/core/proto/trading-engine.proto` 的
 * `FillInfo` / `OrderHistoryInfo` 消息，作为 TS 侧手写契约。
 * 不 import `services/live-trading`（依赖层级合规，见 design.md D1）。
 *
 * @see {@link ../../../trading-engine/core/proto/trading-engine.proto}
 */

/** OKX 成交明细（镜像 proto `FillInfo`） */
export interface FillInfo {
  /** 合约 ID（如 `PUMP-USDT-SWAP`） */
  instId: string
  /** 成交 ID */
  tradeId: string
  /** 订单 ID */
  orderId: string
  /** 买卖方向（buy / sell） */
  side: string
  /** 成交价格（Decimal 序列化为字符串） */
  fillPx: string
  /** 成交数量（Decimal 序列化为字符串） */
  fillQty: string
  /** 成交时间（Unix 毫秒） */
  fillTime: number
  /** 手续费（Decimal 序列化为字符串） */
  fee: string
  /** 手续费币种 */
  feeCcy: string
  /** 盈亏（Decimal 序列化为字符串） */
  pnl: string
  /** 持仓方向（long / short） */
  posSide: string
}

/** OKX 历史订单（镜像 proto `OrderHistoryInfo`） */
export interface OrderHistoryInfo {
  /** 合约 ID（如 `PUMP-USDT-SWAP`） */
  instId: string
  /** 订单 ID */
  orderId: string
  /** 买卖方向（buy / sell） */
  side: string
  /** 持仓方向（long / short） */
  posSide: string
  /** 订单类型（market / limit / ...） */
  orderType: string
  /** 委托数量（Decimal 序列化为字符串） */
  sz: string
  /** 成交数量（Decimal 序列化为字符串） */
  fillSz: string
  /** 成交均价（Decimal 序列化为字符串） */
  avgPx: string
  /** 订单状态（filled / canceled / live / partially_filled） */
  state: string
  /** 创建时间（Unix 毫秒） */
  cTime: number
  /** 更新时间（Unix 毫秒） */
  uTime: number
  /** 盈亏（Decimal 序列化为字符串） */
  pnl: string
  /** 成交手续费（Decimal 序列化为字符串） */
  fillFee: string
  /** 成交手续费币种 */
  fillFeeCcy: string
  /** 委托价（限价单专有，Decimal 序列化为字符串） */
  px: string
  /** 订单类别（normal / twap / adl / mmp） */
  category: string
  /** 杠杆倍数（字符串） */
  lever: string
  /** 交易所，固定为 `OKX` */
  exchange: string
}

/** `getFills` 请求参数（镜像 proto `GetFillsRequest`） */
export interface GetFillsParams {
  /** 交易所，固定 `OKX` */
  exchange: string
  /** 合约类型（SWAP / SPOT 等），默认 SWAP */
  instType?: string
  /** 起始时间（Unix 毫秒） */
  begin?: number
  /** 结束时间（Unix 毫秒） */
  end?: number
  /** 返回条数上限，默认 100 */
  limit?: number
}

/** `getOrdersHistory` 请求参数（镜像 proto `GetOrdersHistoryRequest`） */
export interface GetOrdersHistoryParams {
  /** 交易所，固定 `OKX` */
  exchange: string
  /** 合约类型（SWAP / SPOT 等），默认 SWAP */
  instType?: string
  /** 订单状态过滤（可选） */
  state?: string
  /** 起始时间（Unix 毫秒） */
  begin?: number
  /** 结束时间（Unix 毫秒） */
  end?: number
  /** 返回条数上限，默认 100 */
  limit?: number
}

/**
 * `parseInstrument` 的解析结果。
 *
 * 将 OKX `instId` 拆解为归档表所需的标的维度。
 */
export interface ParsedInstrument {
  /** 交易所，固定 `OKX` */
  exchange: string
  /** 去掉后缀标识后的主体代码（如 `PUMP-USDT`） */
  symbol: string
  /** 市场类型，固定 `crypto` */
  marketType: string
  /** 合约类型（perpetual / spot / future / option） */
  instrumentType: string
}
