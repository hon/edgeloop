import Fastify from 'fastify'
import { initialize, setupTelemetry } from '@hon/trading-agents/telemetry'
import { registerScannerRoutes } from './routes/scan'
import { registerEngineRoutes } from './routes/engine'

const PORT = Number(process.env.PORT) || 4000
const HOST = process.env.HOST || '0.0.0.0'

async function main(): Promise<void> {
  // 初始化 OpenTelemetry（幂等，多次调用安全）
  initialize({
    serviceName: 'orchestrator',
    systemMetrics: process.env.TELEMETRY_SYSTEM_METRICS === 'true',
  })

  const app = Fastify({ logger: true })

  // 注册遥测钩子（自动 Span、x-trace-id、/metrics 端点）
  setupTelemetry(app)

  // 健康检查
  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // 路由注册
  await registerScannerRoutes(app)
  await registerEngineRoutes(app)

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Orchestrator listening on ${HOST}:${PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
