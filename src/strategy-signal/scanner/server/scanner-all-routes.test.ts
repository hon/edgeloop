import type { LocalDataStore } from '@hon/trading-agents/market-data'
import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import { registerScannerAllRoutes } from './scanner-all-routes'
import './rules'

describe('POST /api/scan-all', () => {
  const mockStore: LocalDataStore = {
    query: vi.fn<LocalDataStore['query']>().mockResolvedValue([]),
    batch: vi.fn(),
    getAvailableSymbols: vi.fn<LocalDataStore['getAvailableSymbols']>().mockResolvedValue([
      { exchange: 'TEST', base: 'SYM1' },
      { exchange: 'TEST', base: 'SYM2' },
    ]),
    getSyncStatus: vi.fn(),
    close: vi.fn(),
  } as unknown as LocalDataStore

  async function buildApp(store: LocalDataStore = mockStore) {
    const app = Fastify()
    await registerScannerAllRoutes(app, store)
    await app.ready()
    return app
  }

  it('should return 200 with matched symbols', async () => {
    const app = await buildApp()
    const payload = {
      source: 'test',
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    }

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload,
    })
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body).toHaveProperty('matched')
    expect(Array.isArray(body.matched)).toBe(true)

    expect(mockStore.getAvailableSymbols).toHaveBeenCalled()
    expect(mockStore.query).toHaveBeenCalledTimes(2)

    await app.close()
  })

  it('should return 400 for missing rules', async () => {
    const app = await buildApp()

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: { source: 'test' },
    })
    expect(res.statusCode).toBe(400)

    await app.close()
  })

  it('should return 500 when store.query throws during scan', async () => {
    const brokenStore: LocalDataStore = {
      ...mockStore,
      query: vi.fn().mockRejectedValue(new Error('Scan failed')),
    } as unknown as LocalDataStore
    const app = await buildApp(brokenStore)

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: {
        source: 'test',
        rules: [{ type: 'volume_spike', params: {} }],
      },
    })
    expect(res.statusCode).toBe(500)

    await app.close()
  })

  it('should return 500 when getAvailableSymbols throws', async () => {
    const brokenStore: LocalDataStore = {
      ...mockStore,
      getAvailableSymbols: vi.fn().mockRejectedValue(new Error('Source unavailable')),
    } as unknown as LocalDataStore
    const app = await buildApp(brokenStore)

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: {
        source: 'test',
        rules: [{ type: 'volume_spike', params: {} }],
      },
    })
    expect(res.statusCode).toBe(500)

    await app.close()
  })
})

describe('POST /api/scan-all/stream', () => {
  const mockStore: LocalDataStore = {
    query: vi.fn<LocalDataStore['query']>().mockResolvedValue([]),
    batch: vi.fn(),
    getAvailableSymbols: vi.fn<LocalDataStore['getAvailableSymbols']>().mockResolvedValue([
      { exchange: 'TEST', base: 'SYM1' },
      { exchange: 'TEST', base: 'SYM2' },
    ]),
    getSyncStatus: vi.fn(),
    close: vi.fn(),
  } as unknown as LocalDataStore

  async function buildApp(store: LocalDataStore = mockStore) {
    const app = Fastify()
    await registerScannerAllRoutes(app, store)
    await app.ready()
    return app
  }

  it('POST /api/scan-all/stream 返回 SSE 事件流', async () => {
    const app = await buildApp()

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all/stream',
      payload: {
        source: 'test',
        rules: [{ type: 'rsi', params: {} }],
      },
    })

    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('text/event-stream')

    const body = res.body
    expect(body).toContain('event: progress')
    expect(body).toContain('event: complete')
    expect(body).toContain('"scanned"')
    expect(body).toContain('"total"')
    expect(body).toContain('"percent"')

    await app.close()
  })

  it('POST /api/scan-all/stream 无 rules 时返回 400', async () => {
    const app = await buildApp()

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all/stream',
      payload: { source: 'test' },
    })

    expect(res.statusCode).toBe(400)

    await app.close()
  })

  it('POST /api/scan-all/stream getAvailableSymbols 失败时返回 503', async () => {
    const brokenStore: LocalDataStore = {
      ...mockStore,
      getAvailableSymbols: vi.fn().mockRejectedValue(new Error('TLS 握手失败: read ECONNRESET')),
    } as unknown as LocalDataStore
    const app = await buildApp(brokenStore)

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all/stream',
      payload: {
        source: 'test',
        rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
      },
    })

    expect(res.statusCode).toBe(503)
    const body = JSON.parse(res.body)
    expect(body.error).toContain('数据源不可用')
    expect(body.error).toContain('TLS 握手失败')

    await app.close()
  })
})
