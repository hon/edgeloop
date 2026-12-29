import type { FastifyInstance } from 'fastify'
import { ErrorCodes } from '@hon/edgeloop-errors'
import { requireAuth } from '@hon/edgeloop-shared-auth'
import { tradingEngineStub } from '../stubs/trading-engine'

/**
 * 注册交易引擎路由到编排层 Fastify 实例。
 *
 * 路由职责：
 * - POST /api/v1/order — 执行交易（Phase 2.3 前返回 mock）
 * - GET /api/v1/positions — 查询持仓（Phase 2.3 前返回空数组）
 *
 * @param app - Fastify 实例
 */
export async function registerEngineRoutes(app: FastifyInstance): Promise<void> {
  /**
   * 执行交易。
   *
   * POST /api/v1/order
   *
   * Phase 2.3 前返回 mock 响应，响应中标注 `notice: 'mock'`。
   */
  app.post<{
    Body: {
      symbol: string
      side: 'buy' | 'sell'
      type: 'market' | 'limit'
      quantity: string
      price?: string
    }
  }>('/api/v1/order', { preHandler: requireAuth }, async (request, reply) => {
    const { symbol, side, type, quantity, price } = request.body

    if (!symbol || !side || !type || !quantity) {
      return reply.status(400).send({
        code: ErrorCodes.SHARED_PARAM_INVALID.code,
        message: '缺少必填字段: symbol, side, type, quantity',
      })
    }

    const result = await tradingEngineStub.executeOrder({ symbol, side, type, quantity, price })
    return reply.send({ ...result, notice: 'mock' })
  })

  /**
   * 查询持仓。
   *
   * GET /api/v1/positions
   *
   * Phase 2.3 前返回空数组。
   */
  app.get<{
    Querystring: { symbols?: string }
  }>('/api/v1/positions', { preHandler: requireAuth }, async (request, reply) => {
    const symbols = request.query.symbols?.split(',').filter(Boolean)
    const positions = await tradingEngineStub.getPositions(symbols)
    return reply.send(positions)
  })
}
