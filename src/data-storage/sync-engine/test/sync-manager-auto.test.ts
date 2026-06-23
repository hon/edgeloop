import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { SyncManager } from '../src/sync-manager'
import { SyncStateManager } from '../src/sync-state'
import { loadConfigFromString } from '../src/config'
import type { SyncSource, SyncReport } from '../src/source/base'
import type { DbWriter } from '../src/sink/types'

/** Mock DbWriter 避免加载原生 duckdb.node 绑定 */
const mockDbWriter: DbWriter = {
  initialize: vi.fn().mockResolvedValue(undefined),
  close: vi.fn().mockResolvedValue(undefined),
  insertCrypto: vi.fn().mockResolvedValue(undefined),
  insertAStock: vi.fn().mockResolvedValue(undefined),
  insertAdjustFactor: vi.fn().mockResolvedValue(undefined),
  insertStockInfo: vi.fn().mockResolvedValue(undefined),
  insertPytdxFinancial: vi.fn().mockResolvedValue(undefined),
  insertPytdxXdxr: vi.fn().mockResolvedValue(undefined),
  insertPytdxCategory: vi.fn().mockResolvedValue(undefined),
  getMaxTimestamp: vi.fn().mockResolvedValue(0),
}

class MockCryptoSource implements SyncSource {
  readonly exchange = 'MOCK'
  readonly kind = 'crypto' as const
  connect = vi.fn()
  fetchSymbols = vi.fn().mockResolvedValue(['BTC-USDT', 'ETH-USDT'])
  fetchKlines = vi.fn().mockResolvedValue([] as any[])
}

describe('SyncManager.runAuto', () => {
  let tmpDir: string
  let dbPath: string
  let statePath: string

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'sync-auto-'))
    dbPath = join(tmpDir, 'kline.db')
    statePath = join(tmpDir, 'sync.state.json')
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
    ;(SyncManager as any).factories.delete('MOCK')
  })

  it('未启用 autoSync 的交易所跳过', async () => {
    const config = loadConfigFromString(JSON.stringify({
      exchanges: {
        MOCK: {
          enabled: true,
          intervals: ['1h'],
          symbols: 'all',
          backfill: { batchSize: 100, maxConcurrent: 1 },
        },
      },
    }))
    const state = new SyncStateManager(statePath)
    const db = mockDbWriter
    SyncManager.registerSource('MOCK', () => new MockCryptoSource())
    const manager = new SyncManager(config, state, db)
    const reports = await manager.runAuto()
    expect(reports).toEqual([])
    db.close()
  })

  it('autoSync.enabled = true 的交易所执行同步', async () => {
    const config = loadConfigFromString(JSON.stringify({
      exchanges: {
        MOCK: {
          enabled: true,
          intervals: ['1h'],
          symbols: 'all',
          backfill: { batchSize: 100, maxConcurrent: 1 },
          autoSync: { enabled: true },
        },
      },
    }))
    const state = new SyncStateManager(statePath)
    const db = mockDbWriter
    await db.initialize()
    SyncManager.registerSource('MOCK', () => new MockCryptoSource())
    const manager = new SyncManager(config, state, db)
    const reports = await manager.runAuto()
    expect(Array.isArray(reports)).toBe(true)
    db.close()
  })
})
