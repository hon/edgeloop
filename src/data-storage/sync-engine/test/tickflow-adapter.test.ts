import { describe, it, expect, vi } from 'vitest'
import { TickFlowAdapter } from '../src/sources/tickflow/tickflow-adapter'

// Mock TickFlowClient
vi.mock('../src/sources/tickflow/client', () => ({
  TickFlowClient: class MockTickFlowClient {
    constructor(_config: any) {}
    async getExchangeInstruments() {
      return [
        { exchange: 'SH', symbol: '600000', type: 'stock' },
        { exchange: 'SZ', symbol: '000001', type: 'stock' },
      ]
    }
    async getKlines() {
      return {
        timestamp: [1700000000000],
        open: [10.5],
        high: [11.2],
        low: [10.3],
        close: [11.0],
        volume: [1000000],
      }
    }
  },
}))

describe('TickFlowAdapter', () => {
  it('exchange 返回 TICKFLOW', () => {
    const adapter = new TickFlowAdapter({ apiKey: 'test' })
    expect(adapter.exchange).toBe('TICKFLOW')
  })

  it('kind 返回 a-stock', () => {
    const adapter = new TickFlowAdapter({ apiKey: 'test' })
    expect(adapter.kind).toBe('a-stock')
  })

  it('fetchSymbols 返回标的列表', async () => {
    const adapter = new TickFlowAdapter({ apiKey: 'test' })
    const symbols = await adapter.fetchSymbols()
    expect(symbols).toContain('600000')
    expect(symbols).toContain('000001')
  })

  it('fetchKlines 返回 ARawRow 格式', async () => {
    const adapter = new TickFlowAdapter({ apiKey: 'test' })
    const rows = await adapter.fetchKlines('600000', '1D', 1700000000000, 1700086400000)
    expect(rows).toHaveLength(1)
    expect(rows[0].close).toBe(11.0)
    expect(rows[0].volume).toBe(1000000)
    // 验证 ARawRow 扩展字段
    expect(rows[0]).toHaveProperty('dateClosed')
    expect(rows[0]).toHaveProperty('adjustFlag')
    expect(rows[0]).toHaveProperty('dataSource', 'TICKFLOW')
  })

  it('connect 和 disconnect 不抛出错误', async () => {
    const adapter = new TickFlowAdapter({ apiKey: 'test' })
    await expect(adapter.connect({})).resolves.toBeUndefined()
    await expect(adapter.disconnect()).resolves.toBeUndefined()
  })
})
