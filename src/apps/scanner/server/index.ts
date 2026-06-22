import { config } from 'dotenv'
config({ path: '../../../.env' })
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { registerScannerRoutes } from './scanner-routes'
import { registerScannerAllRoutes } from './scanner-all-routes'
import { registerScannerMetadataRoutes } from './scanner-metadata-routes'
import { initialize, setupTelemetry } from '@hon/edgeloop/telemetry'
import { PgDataStore } from '@hon/edgeloop/market-data'

const PORT = Number(process.env.PORT) || 3000
const HOST = process.env.HOST || '0.0.0.0'

async function main() {
  // 初始化 OpenTelemetry（幂等，多次调用安全）
  initialize({
    serviceName: 'scanner',
    systemMetrics: process.env.TELEMETRY_SYSTEM_METRICS === 'true',
  })

  const app = Fastify({ logger: true })

  // 注册遥测钩子（自动 Span、x-trace-id、/metrics 端点）
  setupTelemetry(app)

  // 健康检查
  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // 元数据路由优先注册
  await registerScannerMetadataRoutes(app)

  // PgDataStore 仅用于 getAvailableSymbols（获取全部标的列表），扫描执行委托 Runner
  let store: PgDataStore | undefined
  const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
  try {
    store = new PgDataStore(pgUrl)
    app.log.info(`PgDataStore 已连接 (用于标的列表)`)
  } catch (e) {
    app.log.warn('PgDataStore 连接失败，/api/scan-all 将不可用')
  }

  await registerScannerRoutes(app)
  if (store) {
    await registerScannerAllRoutes(app, store)
  }

  // 挂载前端静态文件（非阻塞，目录不存在则仅 API 模式运行）
  const scriptDir = typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url))
  const publicDir = path.resolve(scriptDir, '../dist-public')
  try {
    await app.register(fastifyStatic, {
      root: publicDir,
      prefix: '/',
      wildcard: true,
    })
    app.log.info(`✓ 前端静态文件已挂载: ${publicDir}`)
  } catch {
    app.log.info('前端静态文件目录不存在，仅 API 模式运行')
  }

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Scanner service listening on ${HOST}:${PORT}`)
    app.log.info(`POST /scan → delegates to Strategy Runner at ${process.env.RUNNER_URL || 'http://localhost:3001'}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
