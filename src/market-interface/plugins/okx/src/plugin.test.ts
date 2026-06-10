import { interval } from '@hon/trading-agents-types'
import { lastValueFrom } from 'rxjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OkxPlugin } from './plugin'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch

describe('OkxPlugin', () => {
  const config = {
    apiKey: 'test-key',
    secretKey: 'test-secret',
    passphrase: 'test-pass',
  }

  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('has id "okx"', () => {
    const plugin = new OkxPlugin(config)
    expect(plugin.id).toBe('okx')
  })

  it('connect initializes client', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const plugin = new OkxPlugin(config)
    await expect(plugin.connect({})).resolves.toBeUndefined()
  })

  it('disconnect clears client', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    await plugin.disconnect()
    await expect(plugin.availableSymbols()).rejects.toThrow('Plugin not connected')
  })

  it('availableSymbols returns SymbolDescriptor[]', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: '0',
        data: [
          { instId: 'BTC-USDT-SWAP', baseCcy: 'BTC', quoteCcy: 'USDT', instType: 'SWAP' },
          { instId: 'ETH-USDT-SWAP', baseCcy: 'ETH', quoteCcy: 'USDT', instType: 'SWAP' },
        ],
      }),
    })
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    const symbols = await plugin.availableSymbols()
    expect(symbols).toHaveLength(2)
    expect(symbols[0]).toEqual({ exchange: 'OKX', base: 'BTC-USDT-SWAP' })
    expect(symbols[1]).toEqual({ exchange: 'OKX', base: 'ETH-USDT-SWAP' })
  })

  it('fetchHistorical with type candle returns MarketDataEvent[]', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: '0',
        data: [
          [
            '1780732800000',
            '60971.5',
            '61476.8',
            '60841.7',
            '61330.5',
            '347585.44',
            '3475.8544',
            '212820783.40972',
            '0',
          ],
        ],
      }),
    })
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      from: 1780732800000,
      to: 1780736400000,
      interval: interval('1h'),
    })
    expect(result).toHaveLength(1)
    expect(result[0].type).toBe('candle')
    if (result[0].type === 'candle') {
      expect(result[0].meta.symbol).toBe('OKX:BTC-USDT-SWAP')
      expect(result[0].meta.source).toBe('okx')
      expect(result[0].payload.open).toBe(60971.5)
    }
  })

  it('fetchHistorical with non-candle type throws', async () => {
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    await expect(
      plugin.fetchHistorical({ type: 'trade', symbol: 'OKX:BTC-USDT-SWAP', from: 1000, to: 2000 }),
    ).rejects.toThrow('不支持的数据类型')
  })

  it('subscribe returns error observable', async () => {
    const plugin = new OkxPlugin(config)
    const obs = plugin.subscribe('OKX:BTC-USDT-SWAP')
    await expect(lastValueFrom(obs)).rejects.toThrow('暂不支持实时订阅')
  })

  it('unsubscribe is a no-op', () => {
    const plugin = new OkxPlugin(config)
    expect(() => plugin.unsubscribe('OKX:BTC-USDT-SWAP')).not.toThrow()
  })

  it('fetchHistorical passes limit=300 to API', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: '0',
        data: [
          [
            '1780732800000',
            '60971.5',
            '61476.8',
            '60841.7',
            '61330.5',
            '347585.44',
            '3475.8544',
            '212820783.40972',
            '0',
          ],
        ],
      }),
    })
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      from: 1780732800000,
      to: 1780736400000,
      interval: interval('1h'),
    })
    const calledUrl = mockFetch.mock.calls[0][0] as string
    expect(calledUrl).toContain('limit=300')
  })
})
