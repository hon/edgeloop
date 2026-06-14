/**
 * Trading Engine Stub — Phase 2.3 前提供 mock 实现。
 *
 * 接口签名与 proto 定义的 TradingEngine service 一致
 *（proto snake_case → TS camelCase 映射）。
 *
 * @see src/shared/proto/engine.proto
 */

export interface ExecuteOrderParams {
  /** 交易对 */
  symbol: string
  /** 交易方向: 'buy' | 'sell' */
  side: 'buy' | 'sell'
  /** 订单类型: 'market' | 'limit' */
  type: 'market' | 'limit'
  /** 数量 */
  quantity: string
  /** 限价单价格（市价单不传） */
  price?: string
}

export interface ExecuteOrderResult {
  orderId: string
  status: string
  filledQuantity: string
}

export interface Position {
  symbol: string
  quantity: string
  avgPrice: string
}

/**
 * Trading Engine Stub 实例。
 *
 * 所有方法返回 mock 数据。Phase 2.3 替换为真实 TradingEngine 调用。
 */
export const tradingEngineStub = {
  /**
   * 执行交易。
   * TODO(#2.3): 替换为真实 TradingEngine 调用
   *
   * @param params - 订单参数
   * @returns mock 订单响应，status 标注为 'mock_accepted'
   */
  async executeOrder(params: ExecuteOrderParams): Promise<ExecuteOrderResult> {
    return {
      orderId: `mock-${Date.now()}`,
      status: 'mock_accepted',
      filledQuantity: '0',
    }
  },

  /**
   * 查询持仓。
   * TODO(#2.3): 替换为真实 TradingEngine 调用
   *
   * @param _symbols - 可选，标的过滤列表
   * @returns mock 空持仓列表
   */
  async getPositions(_symbols?: string[]): Promise<Position[]> {
    return []
  },
}
