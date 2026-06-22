import type { PgDataStore } from '@hon/edgeloop/market-data'
import Fastify from 'fastify'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { registerScannerAllRoutes } from './scanner-all-routes'

describe('POST /api/scan-all', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ matched: [], durationMs: 10 }),
      text: () => Promise.resolve(''),
    }))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  const mockStore = {
    query: vi.fn().mockResolvedValue([]),
    getAvailableSymbols: vi.fn().mockResolvedValue([
      { exchange: 'TEST', base: 'SYM1' },
      { exchange: 'TEST', base: 'SYM2' },
    ]),
    close: vi.fn(),
  } as unknown as PgDataStore

  async function buildApp() {
    const app = Fastify()
    await registerScannerAllRoutes(app, mockStore)
    await app.ready()
    return app
  }

  it('Runner 返回匹配结果时正常响应', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        matched: [{ symbol: 'TEST:SYM1', signals: [] }],
        durationMs: 100,
      }),
      text: () => Promise.resolve(''),
    } as Response)

    const app = await buildApp()
    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: { source: 'test', rules: [{ type: 'rsi-oversold', params: {} }] },
    })
    expect(res.statusCode).toBe(200)
  })

  it('缺少 rules 时返回 400', async () => {
    const app = await buildApp()
    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: { source: 'test' },
    })
    expect(res.statusCode).toBe(400)
  })
})
