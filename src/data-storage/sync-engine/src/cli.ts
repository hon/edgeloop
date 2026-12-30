#!/usr/bin/env node

import { config as dotenv } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, mkdirSync } from 'node:fs'
import { createWriteStream } from 'node:fs'
import type { Writable } from 'node:stream'
import { SyncManager } from './sync-manager'
import { SyncStateManager } from './sync-state'
import { Writer } from './sink/writer'
import type { DbWriter } from './sink/types'
import { loadConfig } from './config'
import type { SymbolFilter } from './config'
import { ArchiveService } from './archive/archive-service'
import { TradingEngineArchiveClient } from './archive/engine-client'
import { startTriggerServer } from './archive/trigger-server'
import { OkxAdapter } from './sources/okx/okx-adapter'
import { TickFlowAdapter } from './sources/tickflow/tickflow-adapter'
import { PytdxAdapter } from './sources/pytdx/pytdx-adapter'
import { MootdxAdapter } from './sources/mootdx/mootdx-adapter'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = resolve(__dirname, '..', '..', '..', '..')
const SYNC_DATA_DIR = resolve(PROJECT_ROOT, 'data/market-data-sync')
const DB_PATH = resolve(SYNC_DATA_DIR, 'kline.db')
const STATE_PATH = resolve(SYNC_DATA_DIR, 'sync.state.json')
const CONFIG_PATH = resolve(SYNC_DATA_DIR, 'sync.config.json')

/**
 * 生成日志文件名并创建写流，格式：sync-{exchange}-{YYYY-MM-DD}-{HHmmss}-{类型}.log
 * 所有 console.log/console.error 同时输出到终端和日志文件。
 *
 * @param exchange - 数据源名称（或 'all'）
 * @param syncType - 同步类型：'full' | 'incremental' | 'manual'
 * @returns 日志文件路径
 */
function setupLogging(exchange: string | undefined, syncType: string): string {
  const LOG_DIR = resolve(SYNC_DATA_DIR, 'logs')
  mkdirSync(LOG_DIR, { recursive: true })

  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const timeStr = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const exTag = exchange || 'all'
  const logFile = resolve(LOG_DIR, `sync-${exTag}-${dateStr}-${timeStr}-${syncType}.log`)

  const logStream: Writable = createWriteStream(logFile, { flags: 'a' })

  // 拦截 console.log 和 console.error 同时写文件和终端
  const originalLog = console.log
  const originalError = console.error

  console.log = (...args: unknown[]) => {
    const line = args.map(String).join(' ')
    originalLog(...args)
    logStream.write(line + '\n')
  }

  console.error = (...args: unknown[]) => {
    const line = args.map(String).join(' ')
    originalError(...args)
    logStream.write(line + '\n')
  }

  console.log(`日志文件: ${logFile}`)
  return logFile
}

// 加载 .env（项目根目录）
dotenv({ path: resolve(PROJECT_ROOT, '.env') })

/** 获取可用的代理 URL */
function getProxyUrl(): string | undefined {
  return process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY
}

const proxyUrl = getProxyUrl()
if (proxyUrl) {
  console.log(`[CLI] 使用代理: ${proxyUrl}`)
}

// 注册内置 Source 工厂，使用新 Adapter
// 代理检测：优先用显式传入的 proxyUrl，否则让 OkxClient 内部自动从 http_proxy 环境变量检测
const okxApiKey = process.env.OKX_API_KEY ?? ''
const okxSecretKey = process.env.OKX_SECRET_KEY ?? ''
const okxPassphrase = process.env.OKX_PASSPHRASE ?? ''

SyncManager.registerSource('OKX', () => new OkxAdapter({
  apiKey: okxApiKey,
  secretKey: okxSecretKey,
  passphrase: okxPassphrase,
  // 不传 fetchFn，让 OkxClient 使用其内置的持久化代理隧道（requestWithProxy），
  // 该实现有完整的 chunked encoding 解码和 keep-alive 复用支持。
  // 同时显式传入 proxyUrl 避免模块加载时序问题。
  proxyUrl: proxyUrl,
}))
SyncManager.registerSource('TICKFLOW', () => new TickFlowAdapter({
  apiKey: process.env.TICKFLOW_API_KEY,
  rateLimitPerMin: 9, // TickFlow 免费版限速 10/min，留余量
  maxRetries: 5,
  baseDelayMs: 2000,
  maxDelayMs: 60000,
  symbolFilter: {
    codePrefixes: ['3', '6', '0'],
    excludeNamePatterns: ['ST'],
    minListedDays: 180,
  },
}))
/** A 股标的过滤规则（与 TICKFLOW 一致） */
const aStockFilter: SymbolFilter = {
  codePrefixes: ['3', '6', '0'],
  excludeNamePatterns: ['ST'],
}

SyncManager.registerSource('PYTDX', () => new PytdxAdapter({
  maxRetries: 3,
  symbolFilter: aStockFilter,
}))
SyncManager.registerSource('MOOTDX', () => new MootdxAdapter({
  maxRetries: 3,
  symbolFilter: aStockFilter,
}))

interface CliArgs {
  command: 'sync' | 'status' | 'auto' | 'sync:fills' | 'sync:orders' | 'sync:server'
  exchange?: string
  interval?: string
  symbols?: string[]
  full?: boolean
}

function parseArgs(): CliArgs {
  const args: CliArgs = { command: 'sync' }
  for (let i = 2; i < process.argv.length; i++) {
    switch (process.argv[i]) {
      case '--status':
        args.command = 'status'
        break
      case '--exchange':
        args.exchange = process.argv[++i]
        break
      case '--interval':
        args.interval = process.argv[++i]
        break
      case '--symbol':
        if (!args.symbols) args.symbols = []
        args.symbols.push(process.argv[++i])
        break
      case '--auto':
        args.command = 'auto'
        break
      case '--full':
        args.full = true
        break
      // 归档同步子命令（ADR-005 2D）：sync:fills / sync:orders 跑一次即退出，sync:server 常驻
      case 'sync:fills':
        args.command = 'sync:fills'
        break
      case 'sync:orders':
        args.command = 'sync:orders'
        break
      case 'sync:server':
        args.command = 'sync:server'
        break
    }
  }
  return args
}

/**
 * 创建数据库写入器（PostgreSQL + TimescaleDB）。
 *
 * @returns Writer 实例
 */
function createWriter(): Writer {
  const pgUrl = process.env.DATABASE_URL
  if (!pgUrl) throw new Error('缺少环境变量 DATABASE_URL（必需，用于 PostgreSQL 连接）')
  console.log(`[CLI] PostgreSQL 写入端: ${pgUrl.replace(/\/\/.*@/, '//***@')}`)
  return new Writer(pgUrl)
}

async function main(): Promise<void> {
  const args = parseArgs()

  // 非 status 命令时初始化日志文件（自动命名，无需手动重定向）
  if (args.command !== 'status') {
    const syncType = args.full ? 'full' : args.command === 'auto' ? 'incremental' : 'manual'
    setupLogging(args.exchange, syncType)
  }

  if (args.command === 'status') {
    const statePath = STATE_PATH
    if (!existsSync(statePath)) {
      console.log('暂无同步记录')
      return
    }
    const state = new SyncStateManager(statePath)
    console.log(JSON.stringify(state, null, 2))
    return
  }

  // --- 自动同步 ---
  if (args.command === 'auto') {
    if (!existsSync(CONFIG_PATH)) {
      console.error(`配置文件不存在: ${CONFIG_PATH}`)
      process.exit(1)
    }
    const config = loadConfig(CONFIG_PATH)
    const state = new SyncStateManager(STATE_PATH)
    const db = createWriter()

    try {
      await db.initialize()
      const manager = new SyncManager(config, state, db)
      const reports = await manager.runAuto(args.exchange, args.symbols)

      for (const report of reports) {
        console.log(`[${report.exchange}] 同步完成:`)
        console.log(`  标的数: ${report.symbolCount}`)
        console.log(`  插入行数: ${report.totalRowsInserted}`)
        console.log(`  耗时: ${report.totalDurationMs}ms`)
        if (report.errors.length > 0) {
          console.log(`  错误: ${report.errors.length} 个`)
          for (const e of report.errors) {
            console.log(`    ${e.symbol}/${e.interval}: ${e.error}`)
          }
        }
      }
    } finally {
      db.close()
      state.save()
    }
    return
  }

  // 归档同步：成交明细（跑一次即退出，供 cron 调用）
  if (args.command === 'sync:fills' || args.command === 'sync:orders') {
    const db = createWriter()
    try {
      await db.initialize()
      const client = new TradingEngineArchiveClient()
      const svc = new ArchiveService(db)
      const written = args.command === 'sync:fills'
        ? await svc.syncFills(client)
        : await svc.syncOrders(client)
      console.log(`[${args.command}] 归档写入 ${written} 行`)
      client.close()
    } finally {
      db.close()
    }
    return
  }

  // 归档同步：触发 server（常驻，承接前端 best-effort 触发）
  if (args.command === 'sync:server') {
    const port = Number(process.env.ARCHIVE_SYNC_PORT ?? 3100)
    const db = createWriter()
    await db.initialize()
    const client = new TradingEngineArchiveClient()
    const svc = new ArchiveService(db)
    const server = await startTriggerServer(svc, client, port)
    console.log(`[sync:server] 归档同步触发服务已启动: http://localhost:${port}/trigger`)
    // 常驻；进程退出时释放资源
    const shutdown = () => {
      server.close()
      client.close()
      db.close()
      process.exit(0)
    }
    process.on('SIGINT', shutdown)
    process.on('SIGTERM', shutdown)
    return
  }

  // 原有的 sync 命令
  if (!existsSync(CONFIG_PATH)) {
    console.error(`配置文件不存在: ${CONFIG_PATH}`)
    console.error('请先创建 data/market-data-sync/sync.config.json')
    process.exit(1)
  }

  const config = loadConfig(CONFIG_PATH)
  const state = new SyncStateManager(STATE_PATH)
  const db = createWriter()

  try {
    await db.initialize()
    const manager = new SyncManager(config, state, db)
    const reports = await manager.run(args.exchange, args.interval, args.symbols, args.full)

    for (const report of reports) {
      console.log(`[${report.exchange}] 同步完成:`)
      console.log(`  标的数: ${report.symbolCount}`)
      console.log(`  插入行数: ${report.totalRowsInserted}`)
      console.log(`  耗时: ${report.totalDurationMs}ms`)
      if (report.errors.length > 0) {
        console.log(`  错误: ${report.errors.length} 个`)
        for (const e of report.errors) {
          console.log(`    ${e.symbol}/${e.interval}: ${e.error}`)
        }
      }
    }
  } finally {
    db.close()
    state.save()
  }
}

main().catch(err => {
  console.error('同步失败:', err)
  process.exit(1)
})
