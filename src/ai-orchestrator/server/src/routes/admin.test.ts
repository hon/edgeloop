/**
 * Admin 管理面路由单元测试。
 *
 * 使用 Fastify inject() 测试所有 REST API 端点，
 * 通过 vi.mock 模拟 sync-engine 和 fs 依赖。
 */
import Fastify from 'fastify'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

// ─── Mock @hon/edgeloop-market-data-sync ─────────

// vitest hoists vi.mock to top, factory must reference vi via dynamic import
vi.mock('@hon/edgeloop-market-data-sync', () => {
  return {
    SyncManager: class {
      static registerSource = vi.fn()
      static getRegisteredSources = vi.fn().mockReturnValue(['OKX', 'TICKFLOW'])
      constructor() {}
      run = vi.fn().mockResolvedValue([{
        exchange: 'OKX', symbolCount: 10, totalRowsInserted: 500, totalDurationMs: 3000, errors: [],
      }])
      runAuto = vi.fn().mockResolvedValue([{
        exchange: 'OKX', symbolCount: 10, totalRowsInserted: 500, totalDurationMs: 3000, errors: [],
      }])
    },
    SyncStateManager: class {
      constructor(_path: string) {}
      getSessions = vi.fn().mockReturnValue({
        OKX: {
          'BTC-USDT': {
            '1h': { lastTimestamp: 1718000000000, lastFetched: '2026-06-14T10:00:00.000Z', totalRows: 100 },
            '1D': { lastTimestamp: 1717900000000, lastFetched: '2026-06-13T00:00:00.000Z', totalRows: 50 },
          },
        },
      })
      getLastUpdated = vi.fn().mockReturnValue('2026-06-14T10:00:00.000Z')
      resetSession = vi.fn()
      save = vi.fn()
    },
    Writer: class {
      constructor(_url: string) {}
      initialize = vi.fn().mockResolvedValue(undefined)
      close = vi.fn().mockResolvedValue(undefined)
    },
    loadConfig: vi.fn().mockReturnValue({
      exchanges: {
        OKX: { enabled: true, intervals: ['1h', '1D'], symbols: 'all', backfill: { batchSize: 100, maxConcurrent: 2 } },
      },
    }),
    loadConfigFromString: vi.fn().mockImplementation((json: string) => {
      const parsed = JSON.parse(json)
      if (!parsed.exchanges) throw new Error('配置缺少 exchanges')
      return parsed
    }),
  }
})

// ─── Mock node:fs ──────────────────────────────────────

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    existsSync: vi.fn(() => true),
    writeFileSync: vi.fn(),
    renameSync: vi.fn(),
    readFileSync: vi.fn((path: string) => {
      if (typeof path === 'string' && path.includes('sync.config.json')) {
        return JSON.stringify({
          exchanges: {
            OKX: { enabled: true, intervals: ['1h', '1D'], symbols: 'all', backfill: { batchSize: 100, maxConcurrent: 2 } },
          },
        })
      }
      if (typeof path === 'string' && path.includes('sync.state.json')) {
        return JSON.stringify({
          version: 1,
          lastUpdated: '2026-06-14T10:00:00.000Z',
          sessions: {},
        })
      }
      return ''
    }),
    readdirSync: vi.fn(() => ['test.log']),
    statSync: vi.fn(() => ({ size: 1024, mtime: new Date() })),
    mkdirSync: vi.fn(),
  }
})

import { registerAdminRoutes } from '../routes/admin'
import { setDb } from '../db'
import { Writer } from '@hon/edgeloop-market-data-sync'

// ─── Test app builder ──────────────────────────────────

async function buildApp() {
  const app = Fastify({ logger: false })
  await registerAdminRoutes(app)
  await app.ready()
  return app
}

describe('Admin API — 同步操作', () => {
  let app: Awaited<ReturnType<typeof buildApp>>
  let originalDbUrl: string | undefined

  beforeEach(async () => {
    originalDbUrl = process.env.DATABASE_URL
    process.env.DATABASE_URL = 'postgres://test:test@localhost:5432/test'
    app = await buildApp()
  })

  afterEach(async () => {
    await app.close()
    if (originalDbUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = originalDbUrl
  })

  describe('POST /api/v1/admin/sync/run', () => {
    it('应返回 200 并包含同步报告', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/sync/run',
        payload: { exchange: 'OKX' },
      })
      expect(res.statusCode).toBe(200)
      const body = JSON.parse(res.body)
      expect(body.reports).toHaveLength(1)
      expect(body.reports[0].exchange).toBe('OKX')
    })

    it('同步完成后锁应被释放（连续两次请求均成功）', async () => {
      // 第一次同步
      const res1 = await app.inject({ method: 'POST', url: '/api/v1/admin/sync/run', payload: { exchange: 'OKX' } })
      expect(res1.statusCode).toBe(200)

      // 第二次同步（锁已被释放）
      const res2 = await app.inject({ method: 'POST', url: '/api/v1/admin/sync/run', payload: { exchange: 'OKX' } })
      expect(res2.statusCode).toBe(200)
    })
  })

  describe('POST /api/v1/admin/sync/run-auto', () => {
    it('应返回 200', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/v1/admin/sync/run-auto', payload: {} })
      expect(res.statusCode).toBe(200)
    })
  })
})

describe('Admin API — 状态查询', () => {
  let app: Awaited<ReturnType<typeof buildApp>>

  beforeEach(async () => { app = await buildApp() })
  afterEach(async () => { await app.close() })

  describe('GET /api/v1/admin/sync/status', () => {
    it('应返回 200 和交易所状态概览', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/status' })
      expect(res.statusCode).toBe(200)
      const body = JSON.parse(res.body)
      expect(body.exchanges).toBeInstanceOf(Array)
      expect(body.lastUpdated).toBeDefined()
    })
  })

  describe('GET /api/v1/admin/sync/status/:exchange', () => {
    it('已知数据源应返回 200', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/status/OKX' })
      expect(res.statusCode).toBe(200)
      const body = JSON.parse(res.body)
      expect(body.exchange).toBe('OKX')
    })

    it('未知数据源应返回 404', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/status/UNKNOWN' })
      expect(res.statusCode).toBe(404)
    })
  })

  describe('GET /api/v1/admin/sync/sources', () => {
    it('应返回 200 和数据源列表', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/sources' })
      expect(res.statusCode).toBe(200)
      const body = JSON.parse(res.body)
      expect(body.sources).toContain('OKX')
    })
  })
})

describe('Admin API — 配置管理', () => {
  let app: Awaited<ReturnType<typeof buildApp>>

  beforeEach(async () => { app = await buildApp() })
  afterEach(async () => { await app.close() })

  describe('GET /api/v1/admin/sync/config', () => {
    it('应返回 200', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/config' })
      expect(res.statusCode).toBe(200)
    })
  })

  describe('PUT /api/v1/admin/sync/config', () => {
    it('合法配置应返回 200', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: '/api/v1/admin/sync/config',
        payload: { exchanges: { OKX: { enabled: true, intervals: ['1h'], symbols: 'all', backfill: { batchSize: 100, maxConcurrent: 2 } } } },
      })
      expect(res.statusCode).toBe(200)
    })

    it('非法配置应返回 400', async () => {
      const res = await app.inject({ method: 'PUT', url: '/api/v1/admin/sync/config', payload: { invalid: true } })
      expect(res.statusCode).toBe(400)
    })
  })
})

describe('Admin API — 运维操作', () => {
  let app: Awaited<ReturnType<typeof buildApp>>

  beforeEach(async () => { app = await buildApp() })
  afterEach(async () => { await app.close() })

  describe('POST /api/v1/admin/sync/reset', () => {
    it('应返回 200', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/sync/reset',
        payload: { exchange: 'OKX', symbol: 'BTC-USDT', interval: '1h' },
      })
      expect(res.statusCode).toBe(200)
    })

    it('缺少必填参数应返回 400', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/v1/admin/sync/reset', payload: { exchange: 'OKX' } })
      expect(res.statusCode).toBe(400)
    })
  })

  describe('GET /api/v1/admin/sync/health', () => {
    it('应返回 200 和健康状态', async () => {
      setDb(new Writer('postgres://test:test@localhost:5432/test'))
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/sync/health' })
      expect(res.statusCode).toBe(200)
      const body = JSON.parse(res.body)
      expect(body.status).toBe('ok')
      expect(body.database).toBe('connected')
      expect(body.backend).toBe('postgresql')
      expect(body.config).toBe('readable')
    })
  })
})
