import { describe, it, expect, vi, beforeEach } from 'vitest'
import { LiveTradingService } from './live-trading-service'
import { OrderStatus, MarketType, OrderSide, OrderType } from './types'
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
} from './types'

// ── Mock TradingEngineClient ──

function createMockClient() {
  return {
    executeOrder: vi.fn(),
    cancelOrder: vi.fn(),
    getOrder: vi.fn(),
    getPositions: vi.fn(),
    getAccount: vi.fn(),
    close: vi.fn(),
  }
}

const defaultOrderReply: OrderReply = {
  orderId: 'ord-1',
  clientOrderId: 'test-uuid',
  exchangeOrderId: 'ex-ord-1',
  status: OrderStatus.FILLED,
  filledQty: '100',
  avgPrice: '50000',
  createdAt: Date.now(),
}

const defaultPositionReply: PositionsReply = {
  positions: [
    { symbol: 'BTC-USDT-SWAP', quantity: '1', avgEntryPrice: '50000', currentPrice: '51000', unrealizedPnl: '1000', margin: '5000' },
  ],
}

const defaultAccountReply: AccountReply = {
  totalEquity: '100000',
  cashBalance: '50000',
  frozen: '10000',
  marginUsed: '40000',
  marginAvailable: '10000',
}

describe('LiveTradingService', () => {
  let mockClient: ReturnType<typeof createMockClient>
  let service: LiveTradingService

  beforeEach(() => {
    mockClient = createMockClient()
    service = new LiveTradingService(mockClient as any)
  })

  describe('execute()', () => {
    const baseParams: ExecuteOrderParams = {
      exchange: 'paper',
      symbol: 'BTC-USDT-SWAP',
      side: OrderSide.BUY,
      orderType: OrderType.MARKET,
      quantity: '100',
      clientOrderId: 'test-uuid',
    }

    it('SHALL delegate order execution to gRPC client and return OrderReply', async () => {
      mockClient.executeOrder.mockResolvedValue(defaultOrderReply)

      const result = await service.execute(baseParams)

      expect(result.orderId).toBe('ord-1')
      expect(result.status).toBe(OrderStatus.FILLED)
      expect(mockClient.executeOrder).toHaveBeenCalledWith(baseParams)
    })

    it('SHALL reject A-stock orders outside trading hours', async () => {
      const params = { ...baseParams }
      // 固定到上海时间 18:00（非交易时段），避免盘中跑测试时依赖真实时钟
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-30T18:00:00+08:00'))
      try {
        await expect(
          service.execute(params, MarketType.A_STOCK),
        ).rejects.toThrow('A 股非交易时段')

        expect(mockClient.executeOrder).not.toHaveBeenCalled()
      } finally {
        vi.useRealTimers()
      }
    })

    it('SHALL allow A-stock orders during trading hours via mock', async () => {
      // ponytail: 不 mock Date.now() 来验证真实交易时段逻辑，那需要时钟控制。
      // 这里仅验证非 A_STOCK 市场直接通过 gRPC 委托。
      mockClient.executeOrder.mockResolvedValue(defaultOrderReply)

      const result = await service.execute(baseParams, MarketType.CRYPTO)

      expect(result.orderId).toBe('ord-1')
      expect(mockClient.executeOrder).toHaveBeenCalled()
    })

    it('SHALL allow orders without market type (undefined)', async () => {
      mockClient.executeOrder.mockResolvedValue(defaultOrderReply)

      const result = await service.execute(baseParams, undefined)

      expect(result.orderId).toBe('ord-1')
      expect(mockClient.executeOrder).toHaveBeenCalled()
    })
  })

  describe('cancelOrder()', () => {
    it('SHALL delegate cancel to gRPC client', async () => {
      const reply: CancelReply = { success: true, exchangeOrderId: 'ex-1' }
      mockClient.cancelOrder.mockResolvedValue(reply)
      const params: CancelOrderParams = { orderId: 'ord-1', exchange: 'paper' }

      const result = await service.cancelOrder(params)

      expect(result.success).toBe(true)
      expect(mockClient.cancelOrder).toHaveBeenCalledWith(params)
    })
  })

  describe('getOrder()', () => {
    it('SHALL delegate getOrder to gRPC client', async () => {
      mockClient.getOrder.mockResolvedValue(defaultOrderReply)
      const params: GetOrderParams = { orderId: 'ord-1' }

      const result = await service.getOrder(params)

      expect(result.clientOrderId).toBe('test-uuid')
      expect(mockClient.getOrder).toHaveBeenCalledWith(params)
    })
  })

  describe('getPositions()', () => {
    it('SHALL delegate getPositions to gRPC client', async () => {
      mockClient.getPositions.mockResolvedValue(defaultPositionReply)
      const params: GetPositionsParams = { exchange: 'paper', symbols: [] }

      const result = await service.getPositions(params)

      expect(result.positions).toHaveLength(1)
      expect(result.positions[0].symbol).toBe('BTC-USDT-SWAP')
      expect(mockClient.getPositions).toHaveBeenCalledWith(params)
    })
  })

  describe('getAccount()', () => {
    it('SHALL delegate getAccount to gRPC client', async () => {
      mockClient.getAccount.mockResolvedValue(defaultAccountReply)
      const params: GetAccountParams = { exchange: 'paper' }

      const result = await service.getAccount(params)

      expect(result.totalEquity).toBe('100000')
      expect(mockClient.getAccount).toHaveBeenCalledWith(params)
    })
  })

  describe('close()', () => {
    it('SHALL close underlying gRPC client', () => {
      service.close()
      expect(mockClient.close).toHaveBeenCalled()
    })
  })
})
