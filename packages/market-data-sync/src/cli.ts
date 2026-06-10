#!/usr/bin/env node

import { config as dotenv } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { SyncManager } from './sync-manager'
import { SyncStateManager } from './sync-state'
import { DuckDBWriter } from './sink/db-writer'
import { loadConfig } from './config'
import { OkxSource } from './source/okx-source'
import { TickFlowSource } from './source/tickflow-source'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PROJECT_ROOT = resolve(__dirname, '../../..')
const SYNC_DATA_DIR = resolve(PROJECT_ROOT, 'data/market-data-sync')
const DB_PATH = resolve(SYNC_DATA_DIR, 'kline.db')
const STATE_PATH = resolve(SYNC_DATA_DIR, 'sync.state')
const CONFIG_PATH = resolve(SYNC_DATA_DIR, 'sync.config.json')

// 加载 .env（项目根目录）
dotenv({ path: resolve(PROJECT_ROOT, '.env') })

// 注册内置 Source，从环境变量读取 API 凭证
SyncManager.registerSource('OKX', () => new OkxSource({
  apiKey: process.env.OKX_API_KEY,
  secretKey: process.env.OKX_SECRET_KEY,
  passphrase: process.env.OKX_PASSPHRASE,
}))
SyncManager.registerSource('TICKFLOW', () => new TickFlowSource({
  apiKey: process.env.TICKFLOW_API_KEY,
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

async function main(): Promise<void> {
  const args = parseArgs()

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
    const db = new DuckDBWriter(DB_PATH)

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
  const db = new DuckDBWriter(DB_PATH)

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
