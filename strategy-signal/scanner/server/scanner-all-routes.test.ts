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
    await registerScannerAllRoutes(app, { test: plugin })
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

  it('should return 503 when source not found in plugins', async () => {
    const app = Fastify()
    await registerScannerAllRoutes(app, {})
    await app.ready()

    const res = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: {
        source: 'nonexistent',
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

describe('POST /api/scan-all/stream', () => {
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
    await registerScannerAllRoutes(app, { test: plugin })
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

  it('POST /api/scan-all/stream 无数据源时返回 503', async () => {
    const app2 = Fastify()
    await registerScannerAllRoutes(app2, {})
    await app2.ready()

    const res = await app2.inject({
      method: 'POST',
      url: '/api/scan-all/stream',
      payload: {
        source: 'nonexistent',
        rules: [{ type: 'rsi', params: {} }],
      },
    })

    expect(res.statusCode).toBe(503)

    await app2.close()
  })

  it('POST /api/scan-all/stream availableSymbols 失败时返回 503', async () => {
    const brokenPlugin: DataSourcePlugin = {
      id: 'test',
      availableSymbols: vi.fn().mockRejectedValue(new Error('TLS 握手失败: read ECONNRESET')),
      connect: vi.fn(),
      disconnect: vi.fn(),
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      fetchHistorical: vi.fn(),
    }
    const app = await buildApp(brokenPlugin)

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
