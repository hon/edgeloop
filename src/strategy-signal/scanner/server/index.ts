import { config } from 'dotenv'
// .env 在项目根目录，从 CWD (apps/scanner/) 向上两级
config({ path: '../../.env' })
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { LocalDataStore, PgDataStore } from '@hon/trading-agents/market-data'
import { registerScannerRoutes } from './scanner-routes'
import { registerScannerAllRoutes } from './scanner-all-routes'
import { registerScannerMetadataRoutes } from './scanner-metadata-routes'
import './rules'
import { initialize, setupTelemetry } from '@hon/trading-agents/telemetry'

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

  // 元数据路由无需数据源，优先注册
  await registerScannerMetadataRoutes(app)

  // 创建数据存储实例，根据 DB_KIND 选择后端
  let store: LocalDataStore | PgDataStore | undefined
  const dbPath = process.env.LOCAL_DB_PATH || 'data/market-data-sync/kline.db'

  try {
    const dbKind = process.env.DB_KIND || 'duckdb'
    if (dbKind === 'postgresql') {
      const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/trading_agents'
      store = new PgDataStore(pgUrl)
      app.log.info(`✓ PgDataStore 已连接 (${pgUrl.replace(/\/\/.*@/, '//***@')})`)
    } else {
      store = new LocalDataStore(dbPath)
      app.log.info(`✓ LocalDataStore 已连接 (${dbPath})`)
    }
  } catch (e) {
    app.log.warn({ err: (e as Error).message }, '✗ 数据存储连接失败，POST /scan 将返回 503')
  }

  // 路由始终注册，无可用 store 时返回 503
  await registerScannerRoutes(app, store)
  await registerScannerAllRoutes(app, store!)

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
    const sources = store ? [(process.env.DB_KIND === 'postgresql' ? 'PostgreSQL' : 'DuckDB')] : []
    app.log.info(sources.length > 0 ? `POST /scan-all → 可用数据源: ${sources.join(', ')}` : 'POST /scan-all → 503 (无数据源)')
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
