import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { initialize, setupTelemetry } from '@hon/trading-agents/telemetry'
import { registerScannerRoutes } from './routes/scan'
import { registerEngineRoutes } from './routes/engine'
import { registerAdminRoutes, DB_PATH } from './routes/admin'
import {
  SyncManager,
  DuckDBWriter,
  OkxAdapter,
  TickFlowAdapter,
} from '@hon/trading-agents/market-data-sync'
import type { SyncSource } from '@hon/trading-agents/market-data-sync'

// 兼容 CJS/ESM 双模式：CJS 用 __dirname，ESM 用 import.meta.url
const currentDir = typeof __dirname !== 'undefined'
  ? __dirname
  : dirname(fileURLToPath(import.meta.url))

// 加载 .env 文件（从项目根目录）
dotenv.config({ path: resolve(currentDir, '..', '..', '..', '..', '.env') })

const PORT = Number(process.env.PORT) || 4000
const HOST = process.env.HOST || '0.0.0.0'

/**
 * 模块级 DuckDB 实例，供路由共享使用。
 * 在 `initDuckDB()` 中初始化后设置。
 */
let duckDB: DuckDBWriter | undefined

/**
 * 获取当前 DuckDB 实例。
 * @returns DuckDB 实例，未初始化时为 undefined
 */
export function getDuckDB(): DuckDBWriter | undefined {
  return duckDB
}

/**
 * 注册已配置的数据源工厂。
 *
 * 根据环境变量检测可用的数据源并注册其工厂函数到 SyncManager。
 * 未配置凭证的数据源将被跳过。
 */
function registerDataSources(): void {
  // OKX — 需要 OKX_API_KEY / OKX_SECRET_KEY / OKX_PASSPHRASE
  if (process.env.OKX_API_KEY) {
    SyncManager.registerSource('OKX', () => {
      return new OkxAdapter({
        apiKey: process.env.OKX_API_KEY!,
        secretKey: process.env.OKX_SECRET_KEY!,
        passphrase: process.env.OKX_PASSPHRASE!,
      }) as SyncSource
    })
    console.log('[orchestrator] 已注册数据源: OKX')
  }

  // TICKFLOW — 需要 TICKFLOW_API_KEY
  if (process.env.TICKFLOW_API_KEY) {
    SyncManager.registerSource('TICKFLOW', () => {
      return new TickFlowAdapter({
        apiKey: process.env.TICKFLOW_API_KEY!,
      }) as SyncSource
    })
    console.log('[orchestrator] 已注册数据源: TICKFLOW')
  }

  // PYTDX — 需要 PYTDX_ENABLED，无 npm 导出，通过动态 import 注册
  if (process.env.PYTDX_ENABLED === 'true') {
    try {
      // PytdxAdapter 可能有额外依赖，使用 try-catch 保护
      import('@hon/trading-agents/market-data-sync').then(mod => {
        if ('PytdxAdapter' in mod) {
          SyncManager.registerSource('PYTDX', () => {
            return new (mod as Record<string, new () => SyncSource>).PytdxAdapter()
          })
          console.log('[orchestrator] 已注册数据源: PYTDX')
        }
      }).catch(() => {
        // PytdxAdapter 不可用时静默跳过
      })
    } catch {
      // 动态 import 在同步上下文中失败时跳过
    }
  }
}

/**
 * 初始化 DuckDB 数据库连接。
 *
 * 在 orchestrator 启动时创建 DuckDBWriter 实例并执行表结构迁移。
 * 数据库文件路径与 sync-engine CLI 共用。
 */
async function initDuckDB(): Promise<void> {
  duckDB = new DuckDBWriter(DB_PATH)
  await duckDB.initialize()
}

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

  // 托管 admin 前端静态文件（构建产物位于 src/apps/admin/web/dist/）
  const adminDistPath = join(
    currentDir,
    '..', '..', '..', 'apps', 'admin', 'web', 'dist',
  )
  if (existsSync(adminDistPath)) {
    await app.register(fastifyStatic, {
      root: adminDistPath,
      prefix: '/admin/',
      decorateReply: false,
    })
    // SPA fallback: 未匹配的 /admin/* 路径返回 index.html
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/admin/')) {
        return reply.sendFile('index.html')
      }
      return reply.status(404).send({ code: 'NOT_FOUND', message: '路径未找到' })
    })
    app.log.info(`Admin 前端已托管: ${adminDistPath}`)
  } else {
    app.log.warn(`Admin 前端未构建，路径不存在: ${adminDistPath}`)
  }

  // 注册数据源工厂（在服务启动前）
  registerDataSources()

  // 初始化 DuckDB
  await initDuckDB()
  app.log.info('DuckDB 初始化完成')

  // 路由注册
  await registerScannerRoutes(app)
  await registerEngineRoutes(app)
  await registerAdminRoutes(app)

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Orchestrator listening on ${HOST}:${PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
