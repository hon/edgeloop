import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TickFlowClient } from './client'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch

describe('TickFlowClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('uses default baseUrl when not configured', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: 0, data: {} }),
    })
    const client = new TickFlowClient({})
    await client.getKlines({ symbol: '600000.SH' })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('https://api.tickflow.org'),
      expect.any(Object),
    )
  })

  it('uses configured baseUrl', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: 0, data: {} }),
    })
    const client = new TickFlowClient({ baseUrl: 'https://custom.tickflow.org' })
    await client.getKlines({ symbol: '600000.SH' })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('https://custom.tickflow.org'),
      expect.any(Object),
    )
  })

  it('sets x-api-key header when apiKey is configured', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: 0, data: {} }),
    })
    const client = new TickFlowClient({ apiKey: 'test-key' })
    await client.getKlines({ symbol: '600000.SH' })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({ 'x-api-key': 'test-key' }),
      }),
    )
  })

  it('does not set x-api-key header when apiKey is not configured', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: 0, data: {} }),
    })
    const client = new TickFlowClient({})
    await client.getKlines({ symbol: '600000.SH' })
    const call = mockFetch.mock.calls[0]
    const headers = call[1].headers || {}
    expect(headers['x-api-key']).toBeUndefined()
  })

  it('throws on HTTP error with status', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json: async () => ({}),
    })
    const client = new TickFlowClient({})
    await expect(client.getKlines({ symbol: '600000.SH' })).rejects.toThrow('403 Forbidden')
  })

  it('includes API error msg from response body', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json: async () => ({ msg: 'need apiKey' }),
    })
    const client = new TickFlowClient({})
    await expect(client.getKlines({ symbol: '600000.SH' })).rejects.toThrow('need apiKey')
  })

  it('getKlines calls /v1/klines with query params', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: 0,
        data: {
          timestamp: [1000, 2000],
          open: [10, 11],
          high: [12, 13],
          low: [9, 10],
          close: [11, 12],
          volume: [100, 200],
          amount: [1000, 2200],
        },
      }),
    })
    const client = new TickFlowClient({})
    const result = await client.getKlines({ symbol: '600000.SH', period: '1d', count: 100 })
    expect(result.timestamp).toHaveLength(2)
    expect(result.open).toHaveLength(2)
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/v1/klines'),
      expect.any(Object),
    )
  })

  it('getInstruments calls /v1/instruments with symbols', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            symbol: '600000.SH',
            name: '浦发银行',
            exchange: 'SH',
            code: '600000',
            region: 'CN',
            type: 'stock',
          },
        ],
      }),
    })
    const client = new TickFlowClient({})
    const result = await client.getInstruments(['600000.SH'])
    expect(result).toHaveLength(1)
    expect(result[0].symbol).toBe('600000.SH')
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/v1/instruments?symbols=600000.SH'),
      expect.any(Object),
    )
  })

  it('getExchangeInstruments calls exchange endpoint', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            symbol: '600000.SH',
            name: '浦发银行',
            exchange: 'SH',
            code: '600000',
            region: 'CN',
            type: 'stock',
          },
        ],
      }),
    })
    const client = new TickFlowClient({})
    const result = await client.getExchangeInstruments('SH', 'stock')
    expect(result).toHaveLength(1)
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/v1/exchanges/SH/instruments?type=stock'),
      expect.any(Object),
    )
  })

  it('getExchanges returns exchange list', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          { exchange: 'SH', region: 'CN', count: 3546 },
          { exchange: 'SZ', region: 'CN', count: 4128 },
        ],
      }),
    })
    const client = new TickFlowClient({})
    const result = await client.getExchanges()
    expect(result).toHaveLength(2)
    expect(result[0].exchange).toBe('SH')
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/v1/exchanges'),
      expect.any(Object),
    )
  })
})
