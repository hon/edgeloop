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

/** postgres.js SQL 客户端（只读归档表，注入式，沿用 strategies.ts 模式）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SqlClient = any

interface RouteOptions extends FastifyPluginOptions {
  service: LiveTradingService
  /** 本地 PG 连接（读 trade_fills / trade_orders）；缺失时归档 route 返回 503。 */
  sql?: SqlClient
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

/**
 * 归档读取路由（ADR-005 Phase 3）。
 *
 * 独立注册于 `/api/archive` 前缀下（与 `/api/trade` 交易执行路由分离），
 * 直接读本地 PG 归档表 `trade_fills` / `trade_orders`，响应结构与 `/api/trade/*` 对齐。
 * `DATABASE_URL` 未配置或归档不可用时返回 503，前端自动降级到实时 `/api/trade/*`。
 *
 * @param app - Fastify 实例（注册时带 `/api/archive` prefix）
 * @param opts - 路由选项（含 `sql` 归档连接）
 */
export async function archiveReadRoutes(
  app: FastifyInstance,
  opts: RouteOptions,
): Promise<void> {
  const { sql } = opts

  // ── 归档读取：成交明细（读本地 PG trade_fills） ──
  app.get<{ Querystring: { exchange?: string; begin?: string; end?: string; limit?: string } }>(
    '/fills',
    async (request, reply) => {
      if (!sql) {
        reply.code(503)
        return { error: '归档存储不可用（DATABASE_URL 未配置）' }
      }
      const { exchange, begin, end, limit } = request.query
      const lim = limit ? Math.min(parseInt(limit, 10) || 100, 500) : 100
      const beginMs = begin ? parseInt(begin, 10) : undefined
      const endMs = end ? parseInt(end, 10) : undefined
      try {
        const rows = await sql<Array<{
          instId: string; side: string; fillPx: string; fillQty: string
          fillTime: number; fee: string; feeCcy: string; pnl: string; posSide: string
          orderId: string; tradeId: string
        }>>`
          SELECT
            f.raw_json->>'instId' AS "instId",
            f.side,
            f.fill_px AS "fillPx",
            f.fill_qty AS "fillQty",
            extract(epoch from f.fill_time)::bigint * 1000 AS "fillTime",
            f.fee,
            f.fee_ccy AS "feeCcy",
            f.pnl,
            f.pos_side AS "posSide",
            f.order_id AS "orderId",
            f.trade_id AS "tradeId"
          FROM trade_fills f
          JOIN instruments i ON i.id = f.instrument_id
          WHERE i.exchange = ${exchange ?? 'OKX'}
            AND (${beginMs}::bigint IS NULL OR extract(epoch from f.fill_time)::bigint * 1000 >= ${beginMs})
            AND (${endMs}::bigint IS NULL OR extract(epoch from f.fill_time)::bigint * 1000 <= ${endMs})
          ORDER BY f.fill_time DESC
          LIMIT ${lim}
        `
        return { fills: rows }
      } catch (err) {
        reply.code(500)
        return { error: (err as Error).message }
      }
    },
  )

  // ── 归档读取：历史订单（读本地 PG trade_orders） ──
  app.get<{ Querystring: { exchange?: string; begin?: string; end?: string; limit?: string } }>(
    '/orders',
    async (request, reply) => {
      if (!sql) {
        reply.code(503)
        return { error: '归档存储不可用（DATABASE_URL 未配置）' }
      }
      const { exchange, begin, end, limit } = request.query
      const lim = limit ? Math.min(parseInt(limit, 10) || 100, 500) : 100
      const beginMs = begin ? parseInt(begin, 10) : undefined
      const endMs = end ? parseInt(end, 10) : undefined
      try {
        const rows = await sql<Array<{
          instId: string; side: string; posSide: string; orderId: string
          sz: string; fillSz: string; avgPx: string; state: string
          cTime: number; uTime: number; pnl: string; fillFee: string; fillFeeCcy: string
          px: string; category: string; lever: string; exchange: string
        }>>`
          SELECT
            o.raw_json->>'instId' AS "instId",
            o.side,
            o.pos_side AS "posSide",
            o.order_id AS "orderId",
            o.sz,
            o.fill_sz AS "fillSz",
            o.avg_px AS "avgPx",
            o.state,
            extract(epoch from o.c_time)::bigint * 1000 AS "cTime",
            extract(epoch from o.u_time)::bigint * 1000 AS "uTime",
            o.pnl,
            o.fill_fee AS "fillFee",
            o.fill_fee_ccy AS "fillFeeCcy",
            o.px,
            o.category,
            o.lever::text AS "lever",
            i.exchange
          FROM trade_orders o
          JOIN instruments i ON i.id = o.instrument_id
          WHERE i.exchange = ${exchange ?? 'OKX'}
            AND (${beginMs}::bigint IS NULL OR extract(epoch from o.c_time)::bigint * 1000 >= ${beginMs})
            AND (${endMs}::bigint IS NULL OR extract(epoch from o.c_time)::bigint * 1000 <= ${endMs})
          ORDER BY o.c_time DESC
          LIMIT ${lim}
        `
        return { orders: rows }
      } catch (err) {
        reply.code(500)
        return { error: (err as Error).message }
      }
    },
  )
}
