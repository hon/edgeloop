/**
 * LiveTrading Fastify 路由。
 *
 * 提供 RESTful API 代理到 Rust trading-engine gRPC 服务。
 * 所有请求通过 LiveTradingService 处理，含市场特有业务逻辑。
 *
 * @example
 * ```bash
 * # 执行下单
 * curl -X POST http://localhost:3010/api/trade/execute \
 *   -H 'Content-Type: application/json' \
 *   -d '{"exchange":"paper","symbol":"BTC-USDT-SWAP","side":1,"orderType":1,"quantity":"100","clientOrderId":"uuid"}'
 * ```
 */
import type { FastifyInstance, FastifyPluginOptions } from 'fastify'
import type { LiveTradingService } from './live-trading-service'
import type { MarketType } from './types'

interface RouteOptions extends FastifyPluginOptions {
  service: LiveTradingService
}

export default async function liveTradingRoutes(
  app: FastifyInstance,
  opts: RouteOptions,
): Promise<void> {
  const { service } = opts

  // ── 健康检查 ──
  app.get('/health', async () => ({
    status: 'ok',
    timestamp: Date.now(),
  }))

  // ── 执行下单 ──
  app.post('/execute', async (request, reply) => {
    const body = request.body as Record<string, unknown>
    try {
      const result = await service.execute({
        exchange: String(body.exchange),
        symbol: String(body.symbol),
        side: Number(body.side),
        orderType: Number(body.orderType),
        quantity: String(body.quantity),
        price: body.price !== undefined ? String(body.price) : undefined,
        clientOrderId: String(body.clientOrderId),
      }, body.market !== undefined ? Number(body.market) as MarketType : undefined)
      return result
    } catch (err) {
      reply.code(400)
      return { error: (err as Error).message }
    }
  })

  // ── 撤单 ──
  app.post<{ Body: { orderId: string; exchange: string } }>(
    '/cancel',
    async (request, reply) => {
      try {
        return await service.cancelOrder({
          orderId: request.body.orderId,
          exchange: request.body.exchange,
        })
      } catch (err) {
        reply.code(400)
        return { error: (err as Error).message }
      }
    },
  )

  // ── 查询订单状态 ──
  app.get<{ Querystring: { orderId: string } }>(
    '/order',
    async (request, reply) => {
      const { orderId } = request.query
      if (!orderId) {
        reply.code(400)
        return { error: 'orderId 是必填参数' }
      }
      try {
        return await service.getOrder({ orderId })
      } catch (err) {
        reply.code(400)
        return { error: (err as Error).message }
      }
    },
  )

  // ── 查询持仓 ──
  app.post<{ Body: { exchange: string; symbols?: string[] } }>(
    '/positions',
    async (request, reply) => {
      try {
        return await service.getPositions({
          exchange: request.body.exchange,
          symbols: request.body.symbols ?? [],
        })
      } catch (err) {
        reply.code(400)
        return { error: (err as Error).message }
      }
    },
  )

  // ── 查询账户信息 ──
  app.post<{ Body: { exchange: string } }>(
    '/account',
    async (request, reply) => {
      try {
        return await service.getAccount({ exchange: request.body.exchange })
      } catch (err) {
        reply.code(400)
        return { error: (err as Error).message }
      }
    },
  )

  // ── 查询成交明细 ──
  app.get<{ Querystring: { exchange: string; instType?: string; begin?: string; end?: string; limit?: string } }>(
    '/fills',
    async (request, reply) => {
      const { exchange, instType, begin, end, limit } = request.query
      if (!exchange) {
        reply.code(400)
        return { error: 'exchange 是必填参数' }
      }
      try {
        return await service.getFills({
          exchange,
          instType: instType ?? 'SWAP',
          begin: begin ? parseInt(begin, 10) : undefined,
          end: end ? parseInt(end, 10) : undefined,
          limit: limit ? parseInt(limit, 10) : 100,
        })
      } catch (err) {
        reply.code(400)
        return { error: (err as Error).message }
      }
    },
  )

  // ── 查询历史订单 ──
  app.get<{ Querystring: { exchange: string; instType?: string; state?: string; begin?: string; end?: string; limit?: string } }>(
    '/orders-history',
    async (request, reply) => {
      const { exchange, instType, state, begin, end, limit } = request.query
      if (!exchange) {
        reply.code(400)
        return { error: 'exchange 是必填参数' }
      }
      try {
        return await service.getOrdersHistory({
          exchange,
          instType: instType ?? 'SWAP',
          state,
          begin: begin ? parseInt(begin, 10) : undefined,
          end: end ? parseInt(end, 10) : undefined,
          limit: limit ? parseInt(limit, 10) : 100,
        })
      } catch (err) {
        reply.code(400)
        return { error: (err as Error).message }
      }
    },
  )
}
