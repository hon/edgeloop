import { describe, it, expect, vi } from 'vitest'
import { OkxAdapter } from '../src/sources/okx/okx-adapter'

// Mock OkxClient
vi.mock('../src/sources/okx/client', () => ({
  OkxClient: class MockOkxClient {
    constructor(_config: any) {}
    async getInstruments() {
      return [
        { instId: 'BTC-USDT-SWAP', baseCcy: 'BTC', quoteCcy: 'USDT', instType: 'SWAP' },
        { instId: 'ETH-USDT-SWAP', baseCcy: 'ETH', quoteCcy: 'USDT', instType: 'SWAP' },
      ]
    }
    async getCandles() {
      return [
        ['1700000000000', '50000', '51000', '49000', '50500', '1000', '50000', '1', '0', '0'],
      ]
    }
    close() {}
  },
}))

describe('OkxAdapter', () => {
  it('exchange 返回 OKX', () => {
    const adapter = new OkxAdapter({ apiKey: 'test', secretKey: 's', passphrase: 'p' })
    expect(adapter.exchange).toBe('OKX')
  })

  it('kind 返回 crypto', () => {
    const adapter = new OkxAdapter({ apiKey: 'test', secretKey: 's', passphrase: 'p' })
    expect(adapter.kind).toBe('crypto')
  })

  it('fetchSymbols 返回标的列表', async () => {
    const adapter = new OkxAdapter({ apiKey: 'test', secretKey: 's', passphrase: 'p' })
    const symbols = await adapter.fetchSymbols()
    expect(symbols).toContain('BTC-USDT-SWAP')
    expect(symbols).toContain('ETH-USDT-SWAP')
  })

  it('fetchKlines 返回 CryptoRawRow 格式', async () => {
    const adapter = new OkxAdapter({ apiKey: 'test', secretKey: 's', passphrase: 'p' })
    const rows = await adapter.fetchKlines('BTC-USDT-SWAP', '1h', 1700000000000, 1700086400000)
    expect(rows).toHaveLength(1)
    expect(rows[0].timestampStart).toBe(1700000000000)
    expect(rows[0].close).toBe(50500)
    expect(rows[0].volume).toBe(1000)
    // 验证结构是 CryptoRawRow
    expect(rows[0]).toHaveProperty('quoteVolume')
    expect(rows[0]).toHaveProperty('isComplete')
  })

  it('connect 和 disconnect 不抛出错误', async () => {
    const adapter = new OkxAdapter({ apiKey: 'test', secretKey: 's', passphrase: 'p' })
    await expect(adapter.connect({})).resolves.toBeUndefined()
    await expect(adapter.disconnect()).resolves.toBeUndefined()
  })
})
