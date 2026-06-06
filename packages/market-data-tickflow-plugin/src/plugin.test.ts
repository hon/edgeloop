import { interval } from '@hon/trading-agents-types'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TickFlowPlugin } from './plugin'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch

const shInstrument = {
  symbol: '600000.SH',
  name: '浦发银行',
  exchange: 'SH',
  code: '600000',
  region: 'CN',
  type: 'stock',
}
const szInstrument = {
  symbol: '000001.SZ',
  name: '平安银行',
  exchange: 'SZ',
  code: '000001',
  region: 'CN',
  type: 'stock',
}

describe('TickFlowPlugin', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  function mockAvailableSymbols() {
    mockFetch.mockImplementation((url: string) => {
      if (url.includes('/v1/exchanges/SH/instruments')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: [shInstrument] }),
        })
      }
      if (url.includes('/v1/exchanges/SZ/instruments')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: [szInstrument] }),
        })
      }
      return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
    })
  }

  it('has id "tickflow"', () => {
    const plugin = new TickFlowPlugin({})
    expect(plugin.id).toBe('tickflow')
  })

  it('connect makes availableSymbols work', async () => {
    mockAvailableSymbols()
    const plugin = new TickFlowPlugin({})
    await expect(plugin.connect({})).resolves.toBeUndefined()
    const symbols = await plugin.availableSymbols()
    expect(symbols).toHaveLength(2)
  })

  it('disconnect makes availableSymbols throw', async () => {
    mockAvailableSymbols()
    const plugin = new TickFlowPlugin({})
    await plugin.connect({})
    await plugin.disconnect()
    await expect(plugin.availableSymbols()).rejects.toThrow('Plugin not connected')
  })

  it('connect overrides constructor config apiKey', async () => {
    mockFetch.mockImplementation((url: string) => {
      if (url.includes('/v1/exchanges/')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: [shInstrument] }),
        })
      }
      return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
    })
    const plugin = new TickFlowPlugin({ apiKey: 'default-key' })
    await plugin.connect({ apiKey: 'override-key' })
    await plugin.availableSymbols()
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/v1/exchanges/'),
      expect.objectContaining({
        headers: expect.objectContaining({ 'x-api-key': 'override-key' }),
      }),
    )
  })

  it('availableSymbols returns SymbolDescriptor[]', async () => {
    mockAvailableSymbols()
    const plugin = new TickFlowPlugin({})
    await plugin.connect({})
    const symbols = await plugin.availableSymbols()
    expect(symbols).toHaveLength(2)
    expect(symbols[0]).toEqual({ exchange: 'SH', base: '600000.SH' })
    expect(symbols[1]).toEqual({ exchange: 'SZ', base: '000001.SZ' })
  })

  it('fetchHistorical with type candle returns MarketDataEvent[]', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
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
    const plugin = new TickFlowPlugin({})
    await plugin.connect({})
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: '600000.SH',
      from: 1000,
      to: 2000,
      interval: interval('1d'),
    })
    expect(result).toHaveLength(2)
    expect(result[0].type).toBe('candle')
    if (result[0].type === 'candle') {
      expect(result[0].meta.symbol).toBe('600000.SH')
      expect(result[0].meta.source).toBe('tickflow')
    }
  })

  it('fetchHistorical with non-candle type throws', async () => {
    const plugin = new TickFlowPlugin({})
    await plugin.connect({})
    await expect(
      plugin.fetchHistorical({ type: 'trade', symbol: '600000.SH', from: 1000, to: 2000 }),
    ).rejects.toThrow('不支持的数据类型')
  })

  it('subscribe throws for free tier', () => {
    const plugin = new TickFlowPlugin({})
    expect(() => plugin.subscribe('600000.SH')).toThrow('需配置 apiKey 开启完整服务')
  })

  it('unsubscribe is a no-op', () => {
    const plugin = new TickFlowPlugin({})
    expect(() => plugin.unsubscribe('600000.SH')).not.toThrow()
  })
})
