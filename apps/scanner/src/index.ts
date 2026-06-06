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

const PORT = Number(process.env.PORT) || 3000
const HOST = process.env.HOST || '0.0.0.0'

async function main() {
  const app = Fastify({ logger: true })

  // 健康检查
  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // 元数据路由无需数据源，优先注册
  await registerScannerMetadataRoutes(app)

  // 尝试自动连接数据源（优先 TickFlow，失败则尝试 OKX）
  let plugin: DataSourcePlugin | undefined

  if (process.env.TICKFLOW_API_KEY) {
    try {
      plugin = new TickFlowPlugin({ apiKey: process.env.TICKFLOW_API_KEY })
      await plugin.connect({})
      app.log.info('✓ tickflow 数据源已连接')
    } catch (e) {
      app.log.warn({ err: (e as Error).message }, '✗ tickflow 数据源连接失败')
    }
  }

  if (!plugin && process.env.OKX_API_KEY) {
    try {
      const okxPlugin = new OkxPlugin({
        apiKey: process.env.OKX_API_KEY,
        secretKey: process.env.OKX_SECRET_KEY ?? '',
        passphrase: process.env.OKX_PASSPHRASE ?? '',
      })
      await okxPlugin.connect({})
      plugin = okxPlugin
      app.log.info('✓ okx 数据源已连接')
    } catch (e) {
      app.log.warn({ err: (e as Error).message }, '✗ okx 数据源连接失败')
    }
  }

  if (!plugin) {
    app.log.warn('所有数据源均未连接，POST /scan 将返回 503')
  }

  // 路由始终注册，无数据源时返回 503
  await registerScannerRoutes(app, plugin)
  await registerScannerAllRoutes(app, plugin)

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
      wildcard: false,
    })
    app.log.info(`✓ 前端静态文件已挂载: ${publicDir}`)
  } catch {
    app.log.info('前端静态文件目录不存在，仅 API 模式运行')
  }

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Scanner service listening on ${HOST}:${PORT}`)
    app.log.info(plugin ? 'POST /scan → TickFlow A 股数据' : 'POST /scan → 503 (无数据源)')
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
