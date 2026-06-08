import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OkxClient } from './client'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch

describe('OkxClient', () => {
  const config = {
    apiKey: 'test-api-key',
    secretKey: 'test-secret-key',
    passphrase: 'test-passphrase',
  }

  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('uses default baseUrl https://www.okx.com', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const client = new OkxClient(config)
    await client.getCandles({ instId: 'BTC-USDT-SWAP' })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('https://www.okx.com'),
      expect.any(Object),
    )
  })

  it('uses configured baseUrl', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const client = new OkxClient({ ...config, baseUrl: 'https://test.okx.com' })
    await client.getCandles({ instId: 'BTC-USDT-SWAP' })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('https://test.okx.com'),
      expect.any(Object),
    )
  })

  it('sets auth headers on every request', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const client = new OkxClient(config)
    await client.getCandles({ instId: 'BTC-USDT-SWAP' })

    const callHeaders = mockFetch.mock.calls[0][1]?.headers as Record<string, string>

    expect(callHeaders['OK-ACCESS-KEY']).toBe('test-api-key')
    expect(callHeaders['OK-ACCESS-PASSPHRASE']).toBe('test-passphrase')
    expect(callHeaders['OK-ACCESS-TIMESTAMP']).toBeDefined()
    expect(callHeaders['OK-ACCESS-SIGN']).toBeDefined()
  })

  it('returns candle data on success', async () => {
    const mockData = [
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
      [
        '1780729200000',
        '60757.7',
        '61206.2',
        '60700.1',
        '60971.6',
        '389860.86',
        '3898.6086',
        '237682079.02167',
        '1',
      ],
    ]
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', msg: '', data: mockData }),
    })
    const client = new OkxClient(config)
    const result = await client.getCandles({ instId: 'BTC-USDT-SWAP', bar: '1H', limit: 2 })
    expect(result).toHaveLength(2)
    expect(result[0][0]).toBe('1780732800000')
  })

  it('throws on API error code', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '51000', msg: 'Invalid parameter' }),
    })
    const client = new OkxClient(config)
    await expect(client.getCandles({ instId: 'INVALID' })).rejects.toThrow(
      'OKX API error 51000: Invalid parameter',
    )
  })

  it('throws on HTTP error', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      json: async () => ({ code: '0', msg: '' }),
    })
    const client = new OkxClient(config)
    await expect(client.getCandles({ instId: 'BTC-USDT-SWAP' })).rejects.toThrow('429')
  })

  it('close() 无连接时不抛异常', () => {
    const client = new OkxClient(config)
    expect(() => client.close()).not.toThrow()
  })

  it('close() 正常使用后关闭不抛异常', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const client = new OkxClient(config)
    await client.getCandles({ instId: 'BTC-USDT-SWAP' })
    expect(() => client.close()).not.toThrow()
  })

  it('close() 重复调用不抛异常', () => {
    const client = new OkxClient(config)
    client.close()
    expect(() => client.close()).not.toThrow()
  })
})
