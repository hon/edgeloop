import { describe, it, expect, vi } from 'vitest'
import { TickFlowSource } from '../src/source/tickflow-source'

vi.mock('@hon/trading-agents/market-data-tickflow-plugin', () => ({
  TickFlowPlugin: class MockTickFlowPlugin {
    async connect() {}
    async availableSymbols() {
      return [
        { exchange: 'TICKFLOW', base: '600000.SH' },
        { exchange: 'TICKFLOW', base: '000001.SZ' },
      ]
    }
    async fetchHistorical() {
      return [
        {
          type: 'candle',
          meta: { source: 'tickflow', symbol: 'TICKFLOW:600000.SH', timestamp: 1700000000000 },
          payload: { interval: '1d', open: 10.5, high: 11.2, low: 10.3, close: 11.0, volume: 1000000 },
        },
      ]
    }
  },
}))

describe('TickFlowSource', () => {
  it('exchange 返回 TICKFLOW', () => {
    const source = new TickFlowSource({})
    expect(source.exchange).toBe('TICKFLOW')
  })

  it('fetchSymbols 返回标的列表', async () => {
    const source = new TickFlowSource({})
    const symbols = await source.fetchSymbols()
    expect(symbols).toContain('600000.SH')
  })

  it('fetchKlines 返回 ARawRow 格式数据', async () => {
    const source = new TickFlowSource({})
    const rows = await source.fetchKlines('600000.SH', '1d', 1700000000000, 1700086400000)
    expect(rows).toHaveLength(1)
    expect(rows[0].close).toBe(11.0)
    expect(rows[0].volume).toBe(1000000)
  })
})
