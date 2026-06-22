import Fastify from 'fastify'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { registerScannerMetadataRoutes } from './scanner-metadata-routes'

describe('GET /api/rules', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(() => { vi.unstubAllGlobals() })

  async function buildApp() {
    const app = Fastify()
    await registerScannerMetadataRoutes(app)
    await app.ready()
    return app
  }

  it('代理 Runner 规则列表', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([
        { id: 'rsi-oversold', name: 'RSI 超卖', description: 'RSI 低于阈值' },
      ]),
    } as Response)

    const app = await buildApp()
    const res = await app.inject({ method: 'GET', url: '/api/rules' })
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body).toHaveLength(1)
    expect(body[0].id).toBe('rsi-oversold')
  })

  it('Runner 不可用时返回 503', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('Connection refused'))

    const app = await buildApp()
    const res = await app.inject({ method: 'GET', url: '/api/rules' })
    expect(res.statusCode).toBe(503)
  })
})
