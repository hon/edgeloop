import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import { registerScannerRoutes } from './scanner-routes'
import './rules'

describe('POST /scan', () => {
  const mockPlugin: DataSourcePlugin = {
    id: 'test',
    availableSymbols: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    fetchHistorical: vi.fn().mockResolvedValue([]),
  }

  async function buildApp(plugin: DataSourcePlugin = mockPlugin) {
    const app = Fastify()
    await registerScannerRoutes(app, plugin)
    await app.ready()
    return app
  }

  it('should return 200 with matched symbols', async () => {
    const app = await buildApp()

    const response = await app.inject({
      method: 'POST',
      url: '/scan',
      payload: {
        source: 'test',
        symbols: ['TEST:BTC'],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
      },
    })

    expect(response.statusCode).toBe(200)
    const body = JSON.parse(response.body)
    expect(body).toHaveProperty('matched')

    await app.close()
  })

  it('should return 400 for missing required fields', async () => {
    const app = await buildApp()

    const response = await app.inject({
      method: 'POST',
      url: '/scan',
      payload: {
        source: 'test',
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [],
      },
    })

    expect(response.statusCode).toBe(400)

    await app.close()
  })

  it('should return 500 when plugin throws', async () => {
    const brokenPlugin: DataSourcePlugin = {
      ...mockPlugin,
      fetchHistorical: vi.fn().mockRejectedValue(new Error('Plugin not connected')),
    }
    const app = await buildApp(brokenPlugin)

    const response = await app.inject({
      method: 'POST',
      url: '/scan',
      payload: {
        source: 'test',
        symbols: ['TEST:BTC'],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'volume_spike', params: { threshold: 2.0 } }],
      },
    })

    expect(response.statusCode).toBe(500)

    await app.close()
  })

  it('should return 400 for empty symbols list', async () => {
    const app = await buildApp()

    const response = await app.inject({
      method: 'POST',
      url: '/scan',
      payload: {
        source: 'test',
        symbols: [],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'volume_spike', params: { threshold: 2.0 } }],
      },
    })

    expect(response.statusCode).toBe(400)

    await app.close()
  })

  it('should return 503 when no plugin is provided', async () => {
    const app = Fastify()
    await registerScannerRoutes(app) // 不传 plugin
    await app.ready()

    const response = await app.inject({
      method: 'POST',
      url: '/scan',
      payload: {
        source: 'test',
        symbols: ['TEST:BTC'],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'volume_spike', params: { threshold: 2.0 } }],
      },
    })

    expect(response.statusCode).toBe(503)

    await app.close()
  })
})
