import Fastify from 'fastify'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { registerScannerRoutes } from './scanner-routes'

describe('POST /scan', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ matched: [], durationMs: 10 }),
      text: () => Promise.resolve(''),
    }))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  async function buildApp() {
    const app = Fastify()
    await registerScannerRoutes(app)
    await app.ready()
    return app
  }

  it('缺少必要字段时返回 400', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'POST', url: '/scan', body: {} })
    expect(res.statusCode).toBe(400)
  })

  it('Runner 返回匹配结果时正常响应', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        matched: [{ symbol: 'TEST:BTC', signals: [{ ruleId: 'rsi-oversold', evidence: 'RSI=28' }] }],
        durationMs: 150,
      }),
      text: () => Promise.resolve(''),
    } as Response)

    const app = await buildApp()
    const res = await app.inject({
      method: 'POST',
      url: '/scan',
      payload: { symbols: ['TEST:BTC'], interval: '1h', from: 1000, to: 2000, rules: [{ type: 'rsi-oversold', params: {} }] },
    })
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.matched).toHaveLength(1)
  })
})
