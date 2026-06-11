import { config } from 'dotenv'
// .env 在项目根目录，从 CWD (apps/scanner/) 向上两级
config({ path: '../../.env' })
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import { registerScannerRoutes } from './scanner-routes'
import { registerScannerAllRoutes } from './scanner-all-routes'
import { registerScannerMetadataRoutes } from './scanner-metadata-routes'
import './rules'
import { TickFlowPlugin } from '@hon/trading-agents/market-data-tickflow-plugin'
import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'
import { LocalDataSourcePlugin } from '@hon/trading-agents/market-data-local'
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

  // 连接所有可用数据源，构建 source → plugin 映射表
  const plugins: Record<string, DataSourcePlugin> = {}

  if (process.env.TICKFLOW_API_KEY) {
    try {
      const p = new TickFlowPlugin({ apiKey: process.env.TICKFLOW_API_KEY })
      await p.connect({})
      plugins[p.id] = p
      app.log.info('✓ tickflow 数据源已连接')
    } catch (e) {
      app.log.warn({ err: (e as Error).message }, '✗ tickflow 数据源连接失败')
    }
  }

  if (process.env.OKX_API_KEY) {
    try {
      const p = new OkxPlugin({
        apiKey: process.env.OKX_API_KEY,
        secretKey: process.env.OKX_SECRET_KEY ?? '',
        passphrase: process.env.OKX_PASSPHRASE ?? '',
      })
      await p.connect({})
      plugins[p.id] = p
      app.log.info('✓ okx 数据源已连接')
    } catch (e) {
      app.log.warn({ err: (e as Error).message }, '✗ okx 数据源连接失败')
    }
  }

  // 本地数据源（DuckDB），通过环境变量启用
  if (process.env.USE_LOCAL_DATA) {
    try {
      const p = new LocalDataSourcePlugin(
        process.env.LOCAL_DB_PATH || 'data/market-data-sync/kline.db',
      )
      await p.connect({})
      plugins[p.id] = p
      app.log.info('✓ local 数据源已连接 (DuckDB)')
    } catch (e) {
      app.log.warn({ err: (e as Error).message }, '✗ local 数据源连接失败')
    }
  }

  if (Object.keys(plugins).length === 0) {
    app.log.warn('所有数据源均未连接，POST /scan 将返回 503')
  }

  // 路由始终注册，无数据源时返回 503
  // 优先使用本地数据源（USE_LOCAL_DATA=true 时），否则用 tickflow
  await registerScannerRoutes(app, plugins['local'] ?? plugins['tickflow'])
  await registerScannerAllRoutes(app, plugins)

  // 挂载前端静态文件（非阻塞，目录不存在则仅 API 模式运行）
  // 使用脚本所在目录计算路径，兼容 CJS (__dirname) 和 ESM (import.meta.url)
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
    const sources = Object.keys(plugins)
    app.log.info(sources.length > 0 ? `POST /scan-all → 可用数据源: ${sources.join(', ')}` : 'POST /scan-all → 503 (无数据源)')
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
