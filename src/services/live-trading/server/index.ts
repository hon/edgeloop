/**
 * Live-Trading 聚合服务 — 交易编排后端服务。
 *
 * 独立 Fastify 进程，通过 gRPC 与 Rust trading-engine 通信。
 * 职责：接收策略信号 → 市场校验 → 风控叠加 → gRPC 委托执行。
 *
 * @see {@link ../../../openspec/specs/global/broker-gateway-architecture.md}
 *
 * @example
 * ```bash
 * LIVE_TRADING_PORT=3010 TRADING_ENGINE_GRPC=localhost:50051 pnpm start
 * ```
 */
import Fastify from 'fastify'
import postgres from 'postgres'
import { initialize, setupTelemetry } from '@hon/edgeloop/telemetry'
import { TradingEngineClient } from './engine-client'
import { LiveTradingService } from './live-trading-service'
import liveTradingRoutes, { archiveReadRoutes } from './live-trading-routes'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
// ponytail: 轻量读取仓库根 .env，避免为这一个变量引入 dotenv 依赖
function loadDotEnv(): void {
  const p = resolve(process.cwd(), '../../../.env')
  if (!existsSync(p)) return
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]
  }
}
loadDotEnv()

const PORT = Number(process.env.LIVE_TRADING_PORT) || 3010
const HOST = process.env.HOST || '0.0.0.0'
const GRPC_ADDR = process.env.TRADING_ENGINE_GRPC || 'localhost:50051'

async function main() {
  // 初始化 OpenTelemetry（幂等）
  initialize({
    serviceName: 'live-trading',
    systemMetrics: process.env.TELEMETRY_SYSTEM_METRICS === 'true',
  })

  const app = Fastify({ logger: true })

  // 注册遥测钩子（自动 Span、x-trace-id、/metrics 端点）
  setupTelemetry(app)

  // CORS
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Access-Control-Allow-Origin', '*')
    reply.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    reply.header('Access-Control-Allow-Headers', 'Content-Type')
    if (request.method === 'OPTIONS') {
      return reply.status(204).send()
    }
  })

  // 初始化 gRPC 客户端 + 业务服务
  const engineClient = new TradingEngineClient(GRPC_ADDR)
  const service = new LiveTradingService(engineClient)

  // 本地 PG 连接（读归档表，缺失则归档 route 自行 503，不阻断实时交易 API）
  // ponytail: 异常 URL 仅影响归档读取，不应拖垮实时交易 API
  let sql: ReturnType<typeof postgres> | undefined
  if (process.env.DATABASE_URL) {
    try {
      sql = postgres(process.env.DATABASE_URL)
    } catch (err) {
      app.log.warn(`归档 PG 初始化失败，归档路由将返回 503：${(err as Error).message}`)
      sql = undefined
    }
  }

  // 注册交易路由（prefix: /api/trade）
  await app.register(liveTradingRoutes, {
    prefix: '/api/trade',
    service,
    sql,
  })

  // 注册归档读取路由（prefix: /api/archive，与交易执行路由分离）
  await app.register(archiveReadRoutes, {
    prefix: '/api/archive',
    service,
    sql,
  })

  // 优雅关闭
  const shutdown = async () => {
    app.log.info('shutting down live-trading service...')
    service.close()
    if (sql) await sql.end({ timeout: 5 }) // 释放归档 PG 连接池
    await app.close()
  }
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`live-trading service listening on ${HOST}:${PORT}`)
    app.log.info(`→ gRPC trading-engine at ${GRPC_ADDR}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('[live-trading] fatal:', err)
  process.exit(1)
})
