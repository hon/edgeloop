import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { existsSync, readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { initialize, setupTelemetry } from '@hon/edgeloop/telemetry'
import { registerScannerRoutes } from './routes/scan'
import { registerEngineRoutes } from './routes/engine'
import { registerAdminRoutes, DB_PATH } from './routes/admin'
import { registerAuthRoutes } from './routes/auth'
import { registerMarketRoutes } from './routes/market'
import {
  SyncManager,
  Writer,
  OkxAdapter,
  TickFlowAdapter,
  PytdxAdapter,
  MootdxAdapter,
} from '@hon/edgeloop/market-data-sync'
import type { SyncSource } from '@hon/edgeloop/market-data-sync'
import type { DbWriter } from '@hon/edgeloop/market-data-sync'
import { setDb, isDbWriter, getDbSql } from './db'

// 兼容 CJS/ESM 双模式：CJS 用 __dirname，ESM 用 import.meta.url
const currentDir = typeof __dirname !== 'undefined'
  ? __dirname
  : dirname(fileURLToPath(import.meta.url))

// 加载 .env 文件（从项目根目录）
dotenv.config({ path: resolve(currentDir, '..', '..', '..', '..', '.env') })

const PORT = Number(process.env.ORCHESTRATOR_PORT) || 4000
const HOST = process.env.HOST || '0.0.0.0'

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

  // PYTDX — 需要 PYTDX_ENABLED
  if (process.env.PYTDX_ENABLED === 'true') {
    try {
      SyncManager.registerSource('PYTDX', (cfg) => {
        return new PytdxAdapter({
          symbolFilter: cfg.symbolFilter as { codePrefixes?: string[]; excludeNamePatterns?: string[] } | undefined,
        }) as SyncSource
      })
      console.log('[orchestrator] 已注册数据源: PYTDX')
    } catch {
      console.warn('[orchestrator] PYTDX 数据源注册失败（PytdxAdapter 不可用）')
    }
  }

  // MOOTDX — 需要 MOOTDX_ENABLED
  if (process.env.MOOTDX_ENABLED === 'true') {
    try {
      SyncManager.registerSource('MOOTDX', (cfg) => {
        return new MootdxAdapter({
          symbolFilter: cfg.symbolFilter as { codePrefixes?: string[]; excludeNamePatterns?: string[] } | undefined,
        }) as SyncSource
      })
      console.log('[orchestrator] 已注册数据源: MOOTDX')
    } catch {
      console.warn('[orchestrator] MOOTDX 数据源注册失败（MootdxAdapter 不可用）')
    }
  }
}

/**
 * 创建数据库写入器（PostgreSQL + TimescaleDB）。
 */
function createDbWriter(): DbWriter {
  const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
  return new Writer(pgUrl)
}

/**
 * 初始化数据库连接（PostgreSQL + TimescaleDB）并执行用户管理迁移。
 */
async function initDB(): Promise<void> {
  const instance = createDbWriter()
  setDb(instance)
  await instance.initialize()

  // 执行用户管理迁移（002-users.sql）
  if (isDbWriter()) {
    const sql = getDbSql()
    if (sql) {
      const migrationsDir = resolve(currentDir, '..', 'migrations')
      const usersMigration = join(migrationsDir, '002-users.sql')
      if (existsSync(usersMigration)) {
        const sqlContent = readFileSync(usersMigration, 'utf-8')
        await sql.unsafe(sqlContent)
        console.log('[orchestrator] 用户管理迁移已执行')
      } else {
        console.warn('[orchestrator] 002-users.sql 未找到，跳过用户管理迁移')
      }
    }
  }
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

  // 初始化数据库
  await initDB()
  app.log.info('数据库初始化完成')

  // 路由注册
  await registerScannerRoutes(app)
  await registerEngineRoutes(app)
  await registerAdminRoutes(app)

  // 注册市场数据路由
  await registerMarketRoutes(app)
  app.log.info('市场数据路由已注册')

  // 注册认证路由（需要 Writer 的 sql 连接）
  if (isDbWriter()) {
    const sql = getDbSql()
    if (sql) {
      await registerAuthRoutes(app, () => sql)
      app.log.info('认证路由已注册')
    } else {
      app.log.warn('getDbSql() 返回空，认证路由未注册')
    }
  } else {
    app.log.warn('数据库不是 Writer 实例，认证路由未注册')
  }

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Orchestrator listening on ${HOST}:${PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
