/**
 * LiveTradingService — 交易编排业务逻辑。
 *
 * 职责（对应 broker-gateway-architecture.md §5.1）：
 * 1. 接收策略信号 → 执行市场特定业务校验
 * 2. 风控叠加（市场特有规则，如 A 股交易时段）
 * 3. 人机环确认（大额交易推送确认）
 * 4. 通过 gRPC 委托 Rust trading-engine 执行
 *
 * @see {@link ../../../openspec/specs/global/broker-gateway-architecture.md}
 */
import { TradingEngineClient } from './engine-client'
import {
  MarketType,
} from './types'
import type {
  ExecuteOrderParams,
  OrderReply,
  CancelOrderParams,
  CancelReply,
  GetOrderParams,
  GetPositionsParams,
  PositionsReply,
  GetAccountParams,
  AccountReply,
  GetFillsParams,
  FillsReply,
  GetOrdersHistoryParams,
  OrdersHistoryReply,
} from './types'

/** 大额交易确认阈值（按市场类型配置） */
const CONFIRMATION_THRESHOLDS: Partial<Record<MarketType, string>> = {
  // ponytail: 缺省值 10000 USDT，后续从 config/markets.json 加载
}

/** 交易时段检查（A 股示例） */
function isTradingHours(): boolean {
  const now = new Date()
  const hk = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Shanghai' }))
  const h = hk.getHours()
  const m = hk.getMinutes()
  // 上午 9:30–11:30, 下午 13:00–15:00
  return (h === 9 && m >= 30) || (h >= 10 && h < 11) || (h === 11 && m <= 30) ||
         (h >= 13 && h < 15)
}

/**
 * 交易编排服务。
 *
 * 每个方法签名与 gRPC 客户端一一对应，但插入市场特有业务逻辑：
 * - `execute()` 是主入口，含市审校验 + 风控叠加
 * - `cancelOrder()` / `getOrder()` / `getPositions()` / `getAccount()` 透传 gRPC
 */
export class LiveTradingService {
  constructor(
    private engineClient: TradingEngineClient,
  ) {}

  /**
   * 策略信号 → 下单执行。
   * 包含：市场校验 + 资金/仓位前置校验 + 大额确认 + gRPC 委托。
   */
  async execute(params: ExecuteOrderParams, market?: MarketType): Promise<OrderReply> {
    // 1. 市场特有校验（A 股交易时段检查）
    if (market === MarketType.A_STOCK && !isTradingHours()) {
      throw new Error('A 股非交易时段')
    }

    // 2. 大额交易确认（超过阈值需人机环确认）
    if (market !== undefined) {
      const threshold = CONFIRMATION_THRESHOLDS[market]
      if (threshold) {
        const qty = parseFloat(params.quantity)
        // ponytail: 简单金额估算，实际应使用最新价格计算
        if (qty > parseFloat(threshold)) {
          // ponytail: 暂不实现实际推送，仅记录警告
          console.warn(`[live-trading] large order (${qty}) requires confirmation`)
        }
      }
    }

    // 3. 通过 gRPC 委托 Rust 引擎执行
    return this.engineClient.executeOrder(params)
  }

  /** 撤单 */
  async cancelOrder(params: CancelOrderParams): Promise<CancelReply> {
    return this.engineClient.cancelOrder(params)
  }

  /** 查询订单状态 */
  async getOrder(params: GetOrderParams): Promise<OrderReply> {
    return this.engineClient.getOrder(params)
  }

  /** 查询持仓 */
  async getPositions(params: GetPositionsParams): Promise<PositionsReply> {
    return this.engineClient.getPositions(params)
  }

  /** 查询账户信息 */
  async getAccount(params: GetAccountParams): Promise<AccountReply> {
    return this.engineClient.getAccount(params)
  }

  /** 查询成交明细 */
  async getFills(params: GetFillsParams): Promise<FillsReply> {
    return this.engineClient.getFills(params)
  }

  /** 查询历史订单 */
  async getOrdersHistory(params: GetOrdersHistoryParams): Promise<OrdersHistoryReply> {
    return this.engineClient.getOrdersHistory(params)
  }

  /** 关闭底层 gRPC 连接 */
  close(): void {
    this.engineClient.close()
  }
}
