#!/usr/bin/env node

import { config as dotenv } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, mkdirSync } from 'node:fs'
import { createWriteStream } from 'node:fs'
import type { Writable } from 'node:stream'
import { SyncManager } from './sync-manager'
import { SyncStateManager } from './sync-state'
import { DuckDBWriter } from './sink/db-writer'
import { PgWriter } from './sink/pg-writer'
import type { DbWriter } from './sink/types'
import { loadConfig } from './config'
import type { SymbolFilter } from './config'
import { OkxAdapter } from './sources/okx/okx-adapter'
import { TickFlowAdapter } from './sources/tickflow/tickflow-adapter'
import { PytdxAdapter } from './sources/pytdx/pytdx-adapter'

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

interface CliArgs {
  command: 'sync' | 'status' | 'auto'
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
    }
  }
  return args
}

/**
 * 根据环境变量创建数据库写入器。
 *
 * - `DB_KIND=postgresql` → 使用 PgWriter（连接 DATABASE_URL）
 * - 其他 / 未设置 → 使用 DuckDBWriter（保持向后兼容）
 *
 * @returns DbWriter 实例
 */
function createWriter(): DbWriter {
  const dbKind = process.env.DB_KIND || 'duckdb'
  if (dbKind === 'postgresql') {
    const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/trading_agents'
    console.log(`[CLI] 使用 PostgreSQL 写入端: ${pgUrl.replace(/\/\/.*@/, '//***@')}`)
    return new PgWriter(pgUrl)
  }
  console.log(`[CLI] 使用 DuckDB 写入端: ${DB_PATH}`)
  return new DuckDBWriter(DB_PATH)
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
