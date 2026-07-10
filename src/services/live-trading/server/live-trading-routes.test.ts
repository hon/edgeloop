import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import Fastify from 'fastify'
import liveTradingRoutes from './live-trading-routes'
import { MarketType } from './types'
import type { LiveTradingService } from './live-trading-service'

function createMockService() {
  return {
    execute: vi.fn(),
    cancelOrder: vi.fn(),
    getOrder: vi.fn(),
    getPositions: vi.fn(),
    getAccount: vi.fn(),
    close: vi.fn(),
  } as unknown as LiveTradingService
}

describe('LiveTradingRoutes', () => {
  let app: ReturnType<typeof Fastify>
  let mockService: ReturnType<typeof createMockService>

  beforeEach(async () => {
    app = Fastify()
    mockService = createMockService()
    await app.register(liveTradingRoutes, {
      prefix: '/api/trade',
      service: mockService,
    })
    await app.ready()
  })

  afterEach(async () => {
    await app.close()
  })

  describe('GET /api/trade/health', () => {
    it('returns health status', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/trade/health',
      })

      expect(res.statusCode).toBe(200)
      const body = JSON.parse(res.payload)
      expect(body.status).toBe('ok')
      expect(body.timestamp).toBeGreaterThan(0)
    })
  })

  describe('POST /api/trade/execute', () => {
    it('delegates to service.execute and returns result', async () => {
      const expected = { orderId: 'ord-1', status: 4 }
      mockService.execute = vi.fn().mockResolvedValue(expected)

      const res = await app.inject({
        method: 'POST',
        url: '/api/trade/execute',
        payload: {
          exchange: 'paper',
          symbol: 'BTC-USDT-SWAP',
          side: 1,
          orderType: 1,
          quantity: '100',
          clientOrderId: 'uuid',
        },
      })

      expect(res.statusCode).toBe(200)
      expect(JSON.parse(res.payload)).toEqual(expected)
      expect(mockService.execute).toHaveBeenCalled()
    })

    it('returns 400 on service error', async () => {
      mockService.execute = vi.fn().mockRejectedValue(new Error('A 股非交易时段'))

      const res = await app.inject({
        method: 'POST',
        url: '/api/trade/execute',
        payload: {
          exchange: 'paper',
          symbol: 'BTC-USDT-SWAP',
          side: 1,
          orderType: 1,
          quantity: '100',
          clientOrderId: 'uuid',
          market: MarketType.A_STOCK,
        },
      })

      expect(res.statusCode).toBe(400)
      const body = JSON.parse(res.payload)
      expect(body.error).toBe('A 股非交易时段')
    })
  })

  describe('POST /api/trade/cancel', () => {
    it('delegates to service.cancelOrder', async () => {
      mockService.cancelOrder = vi.fn().mockResolvedValue({ success: true, exchangeOrderId: 'ex-1' })

      const res = await app.inject({
        method: 'POST',
        url: '/api/trade/cancel',
        payload: { orderId: 'ord-1', exchange: 'paper' },
      })

      expect(res.statusCode).toBe(200)
      expect(JSON.parse(res.payload).success).toBe(true)
    })
  })

  describe('GET /api/trade/order', () => {
    it('delegates to service.getOrder', async () => {
      mockService.getOrder = vi.fn().mockResolvedValue({ orderId: 'ord-1', status: 2 })

      const res = await app.inject({
        method: 'GET',
        url: '/api/trade/order?orderId=ord-1',
      })

      expect(res.statusCode).toBe(200)
      expect(JSON.parse(res.payload).orderId).toBe('ord-1')
    })

    it('returns 400 when orderId is missing', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/trade/order',
      })

      expect(res.statusCode).toBe(400)
    })
  })

  describe('POST /api/trade/positions', () => {
    it('delegates to service.getPositions', async () => {
      mockService.getPositions = vi.fn().mockResolvedValue({ positions: [] })

      const res = await app.inject({
        method: 'POST',
        url: '/api/trade/positions',
        payload: { exchange: 'paper', symbols: [] },
      })

      expect(res.statusCode).toBe(200)
    })
  })

  describe('POST /api/trade/account', () => {
    it('delegates to service.getAccount', async () => {
      mockService.getAccount = vi.fn().mockResolvedValue({ totalEquity: '100000', cashBalance: '50000' })

      const res = await app.inject({
        method: 'POST',
        url: '/api/trade/account',
        payload: { exchange: 'paper' },
      })

      expect(res.statusCode).toBe(200)
      expect(JSON.parse(res.payload).totalEquity).toBe('100000')
    })
  })
})
