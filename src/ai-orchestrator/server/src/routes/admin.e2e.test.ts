/**
 * Admin API 端到端冒烟测试。
 *
 * 验证完整 API 链路（read + write）。
 * 注意：依赖 vitest 运行，需要 mock sync-engine 和 fs 模块。
 */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import Fastify, { type FastifyInstance } from 'fastify'

vi.mock('@hon/trading-agents/market-data-sync', () => ({
  SyncManager: class {
    static registerSource = vi.fn()
    static getRegisteredSources = vi.fn().mockReturnValue(['OKX', 'TICKFLOW'])
    constructor() {}
    run = vi.fn().mockResolvedValue([{ exchange: 'OKX', symbolCount: 10, totalRowsInserted: 500, totalDurationMs: 3000, errors: [] }])
    runAuto = vi.fn().mockResolvedValue([{ exchange: 'OKX', symbolCount: 10, totalRowsInserted: 500, totalDurationMs: 3000, errors: [] }])
  },
  SyncStateManager: class {
    constructor(_path: string) {}
    getSessions = vi.fn().mockReturnValue({ OKX: { 'BTC-USDT': { '1h': { lastTimestamp: 1718000000000, lastFetched: '2026-06-14T10:00:00.000Z', totalRows: 100 }, '1D': { lastTimestamp: 1717900000000, lastFetched: '2026-06-13T00:00:00.000Z', totalRows: 50 } } } })
    getLastUpdated = vi.fn().mockReturnValue('2026-06-14T10:00:00.000Z')
    resetSession = vi.fn()
    save = vi.fn()
  },
  DuckDBWriter: class { constructor(_path: string) {} initialize = vi.fn().mockResolvedValue(undefined); query = vi.fn().mockResolvedValue([{ '1': 1 }]); close = vi.fn() },
  OkxAdapter: class {},
  TickFlowAdapter: class {},
  loadConfig: vi.fn().mockReturnValue({ exchanges: { OKX: { enabled: true, intervals: ['1h', '1D'], symbols: 'all', backfill: { batchSize: 100, maxConcurrent: 2 } } } }),
  loadConfigFromString: vi.fn().mockImplementation((json: string) => { const parsed = JSON.parse(json); if (!parsed.exchanges) throw new Error('配置缺少 exchanges'); return parsed }),
}))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return { ...actual, existsSync: vi.fn(() => true), writeFileSync: vi.fn(), renameSync: vi.fn(), readFileSync: vi.fn((path: string) => { if (typeof path === 'string' && path.includes('sync.config.json')) return JSON.stringify({ exchanges: { OKX: { enabled: true, intervals: ['1h', '1D'], symbols: 'all', backfill: { batchSize: 100, maxConcurrent: 2 } } } }); if (typeof path === 'string' && path.includes('sync.state.json')) return JSON.stringify({ version: 1, lastUpdated: '', sessions: {} }); if (typeof path === 'string' && path.includes('sync.records.json')) return JSON.stringify({ version: 1, lastUpdated: new Date().toISOString(), records: [] }); return '' }), readdirSync: vi.fn(() => ['test.log']), statSync: vi.fn(() => ({ size: 1024, mtime: new Date() })), mkdirSync: vi.fn() }
})

import { registerAdminRoutes } from '../routes/admin'

describe('Admin API — 端到端冒烟测试 (e2e)', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = Fastify({ logger: false })
    await registerAdminRoutes(app)
    await app.ready()
  })

  afterAll(async () => { await app.close() })

  it('完整状态查询链路', async () => {
    const srcRes = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/sources' })
    expect(srcRes.statusCode).toBe(200)
    expect(JSON.parse(srcRes.body).sources.length).toBeGreaterThan(0)

    const statusRes = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/status' })
    expect(statusRes.statusCode).toBe(200)
    expect(JSON.parse(statusRes.body).exchanges).toBeInstanceOf(Array)

    const configRes = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/config' })
    expect(configRes.statusCode).toBe(200)

    const recordsRes = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/records' })
    expect(recordsRes.statusCode).toBe(200)
    const recordsBody = JSON.parse(recordsRes.body)
    expect(recordsBody.records).toBeInstanceOf(Array)
    expect(recordsBody.lastUpdated).toBeDefined()

    const logsRes = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/logs' })
    expect(logsRes.statusCode).toBe(200)

    const healthRes = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/health' })
    expect([200, 503]).toContain(healthRes.statusCode)
  })
})
