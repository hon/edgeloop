import { describe, it, expect, vi } from 'vitest'
import { OkxSource } from '../src/source/okx-source'

vi.mock('@hon/trading-agents/market-data-okx-plugin', () => ({
  OkxPlugin: class MockOkxPlugin {
    async connect() {}
    async availableSymbols() {
      return [
        { exchange: 'OKX', base: 'BTC-USDT-SWAP' },
        { exchange: 'OKX', base: 'ETH-USDT-SWAP' },
      ]
    }
    async fetchHistorical() {
      return [
        {
          type: 'candle',
          meta: { source: 'okx', symbol: 'OKX:BTC-USDT-SWAP', timestamp: 1700000000000 },
          payload: {
            interval: '1h', open: 50000, high: 51000,
            low: 49000, close: 50500, volume: 1000,
          },
        },
      ]
    }
  },
}))

describe('OkxSource', () => {
  it('exchange 返回 OKX', () => {
    const source = new OkxSource({ apiKey: 'test' })
    expect(source.exchange).toBe('OKX')
  })

  it('fetchSymbols 返回标的列表', async () => {
    const source = new OkxSource({ apiKey: 'test' })
    const symbols = await source.fetchSymbols()
    expect(symbols).toContain('BTC-USDT-SWAP')
    expect(symbols).toContain('ETH-USDT-SWAP')
  })

  it('fetchKlines 返回统一格式的 K 线数据', async () => {
    const source = new OkxSource({ apiKey: 'test' })
    const rows = await source.fetchKlines('BTC-USDT-SWAP', '1h', 1700000000000, 1700086400000)
    expect(rows).toHaveLength(1)
    expect(rows[0].timestampStart).toBe(1700000000000)
    expect(rows[0].close).toBe(50500)
    expect(rows[0].volume).toBe(1000)
  })
})
