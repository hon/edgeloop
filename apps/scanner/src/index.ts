import { config } from 'dotenv'
// .env 在项目根目录，从 CWD (apps/scanner/) 向上两级
config({ path: '../../.env' })
import Fastify from 'fastify'
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import { registerScannerRoutes } from './scanner-routes'
import './rules'
import { TickFlowPlugin } from '@hon/trading-agents/market-data-tickflow-plugin'
import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'

const PORT = Number(process.env.PORT) || 3000
const HOST = process.env.HOST || '0.0.0.0'

async function main() {
  const app = Fastify({ logger: true })

  // 健康检查
  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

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
