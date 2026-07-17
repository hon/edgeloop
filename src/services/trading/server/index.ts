/**
 * Trading 聚合服务 — 交易域轻量后端路由聚合服务。
 *
 * 单 Fastify 进程承载策略 CRUD、交易日志、盘前评分等功能模块。
 * 各模块通过 `app.register()` 以 plugin 形式注册，prefix 由外层统一管理。
 *
 * @example
 * ```bash
 * TRADING_PORT=3003 DATABASE_URL=postgres://... DEFAULT_USER_ID=dev-user pnpm start
 * ```
 */
import Fastify from 'fastify'
import postgres from 'postgres'
import strategiesRoutes from './strategies'
import pretradeRoutes from './pretrade'
import summaryRoutes from './summary'
import { RoundTripSettler } from './round-trip-settler'

const PORT = Number(process.env.TRADING_PORT) || 3003
const HOST = process.env.HOST || '0.0.0.0'

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('错误: DATABASE_URL 环境变量未设置')
  process.exit(1)
}

const DEFAULT_USER_ID = process.env.DEFAULT_USER_ID
if (!DEFAULT_USER_ID) {
  console.error('错误: DEFAULT_USER_ID 环境变量未设置')
  process.exit(1)
}

const sql = postgres(DATABASE_URL)

async function main() {
  const app = Fastify({ logger: true })

  // CORS
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Access-Control-Allow-Origin', '*')
    reply.header('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS')
    reply.header('Access-Control-Allow-Headers', 'Content-Type')
    if (request.method === 'OPTIONS') return reply.status(204).send()
  })

  // 健康检查
  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // 注册策略 CRUD 路由（prefix: /api）
  await app.register(strategiesRoutes, {
    prefix: '/api',
    sql,
    defaultUserId: DEFAULT_USER_ID as string,
  })

  // 注册盘前检查 CRUD 路由
  await app.register(pretradeRoutes, {
    prefix: '/api',
    sql,
    defaultUserId: DEFAULT_USER_ID as string,
  })

  // summary 路由已鉴权（Phase C），不再注入 defaultUserId
  await app.register(summaryRoutes, {
    prefix: '/api',
    sql,
  })

  // ponytail: 后续交易日志等路由模块在此注册

  // 启动 RoundTrip 结算器（定时轮询 trade_fills）
  const settler = new RoundTripSettler(sql)
  settler.start()

  try {
    await app.listen({ port: PORT, host: HOST })
    console.log(`[trading] listening on ${HOST}:${PORT}`)
  } catch (err) {
    console.error('[trading] failed to start:', err)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('[trading] fatal:', err)
  process.exit(1)
})
