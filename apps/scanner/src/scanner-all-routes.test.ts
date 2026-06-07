import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import { registerScannerAllRoutes } from './scanner-all-routes'
import './rules'

describe('POST /api/scan-all', () => {
  const mockPlugin: DataSourcePlugin = {
    id: 'test',
    availableSymbols: vi.fn().mockResolvedValue([
      { exchange: 'TEST', base: 'SYM1' },
      { exchange: 'TEST', base: 'SYM2' },
    ]),
    connect: vi.fn(),
    disconnect: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    fetchHistorical: vi.fn().mockResolvedValue([]),
  }

  async function buildApp(plugin: DataSourcePlugin = mockPlugin) {
    const app = Fastify()
    await registerScannerAllRoutes(app, plugin)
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

    expect(mockPlugin.availableSymbols).toHaveBeenCalled()
    expect(mockPlugin.fetchHistorical).toHaveBeenCalledTimes(2)

    await app.close()
  })

  it('should return 503 when no plugin is provided', async () => {
    const app = Fastify()
    await registerScannerAllRoutes(app)
    await app.ready()

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: {
        source: 'test',
        rules: [{ type: 'volume_spike', params: {} }],
      },
    })
    expect(res.statusCode).toBe(503)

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

  it('should return 500 when plugin throws during scan', async () => {
    const brokenPlugin: DataSourcePlugin = {
      ...mockPlugin,
      fetchHistorical: vi.fn().mockRejectedValue(new Error('Scan failed')),
    }
    const app = await buildApp(brokenPlugin)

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

  it('should return 500 when availableSymbols throws', async () => {
    const brokenPlugin: DataSourcePlugin = {
      ...mockPlugin,
      availableSymbols: vi.fn().mockRejectedValue(new Error('Source unavailable')),
    }
    const app = await buildApp(brokenPlugin)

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
