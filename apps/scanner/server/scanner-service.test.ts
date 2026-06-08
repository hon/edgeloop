import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { Interval, MarketDataEvent } from '@hon/trading-agents-types'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { performScan, performScanStreamed } from './scanner-service'
import './rules'

describe('performScan', () => {
  const mockPlugin: DataSourcePlugin = {
    id: 'test',
    availableSymbols: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    fetchHistorical: vi.fn(),
  }

  const mockCandle = (close: number, volume: number): MarketDataEvent => ({
    type: 'candle',
    meta: { source: 'test', symbol: 'TEST:BTC', timestamp: 1000, receivedAt: 1000 },
    payload: {
      interval: '1h' as Interval,
      open: close - 1,
      high: close + 1,
      low: close - 2,
      close,
      volume,
    },
  })

  it('should return matched symbols that pass all rules', async () => {
    vi.mocked(mockPlugin.fetchHistorical).mockResolvedValue([
      ...Array.from({ length: 10 }, (_, i) => mockCandle(100 + i, 100)),
      mockCandle(105, 300),
    ])

    const result = await performScan(mockPlugin, {
      symbols: ['TEST:BTC'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    })

    expect(result.matched).toHaveLength(1)
    expect(result.matched[0].symbol).toBe('TEST:BTC')
    expect(result.matched[0].evidence).toHaveProperty('volume_spike')
  })

  it('should return empty when no symbol passes all rules', async () => {
    vi.mocked(mockPlugin.fetchHistorical).mockResolvedValue([
      ...Array.from({ length: 10 }, (_, i) => mockCandle(100 + i, 100)),
      mockCandle(105, 110),
    ])

    const result = await performScan(mockPlugin, {
      symbols: ['TEST:BTC'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    })

    expect(result.matched).toHaveLength(0)
  })

  it('should throw on unknown rule type', async () => {
    vi.mocked(mockPlugin.fetchHistorical).mockResolvedValue([mockCandle(100, 100)])

    await expect(
      performScan(mockPlugin, {
        symbols: ['TEST:BTC'],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'nonexistent_rule', params: {} }],
      }),
    ).rejects.toThrow('Unknown rule type')
  })

  it('should handle multiple symbols', async () => {
    vi.mocked(mockPlugin.fetchHistorical).mockResolvedValue([
      ...Array.from({ length: 10 }, (_, i) => mockCandle(100 + i, 100)),
      mockCandle(105, 300),
    ])

    const result = await performScan(mockPlugin, {
      symbols: ['TEST:BTC', 'TEST:ETH'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    })

    expect(result.matched).toHaveLength(2)
  })

})

describe('fetchWithRetry 网络错误重试', () => {
  let mockPlugin: DataSourcePlugin

  /** 生成足够通过 volume_spike 规则的一组 K 线 */
  const enoughCandles = () => [
    ...Array.from({ length: 10 }, (_, i) => ({
      type: 'candle' as const,
      meta: { source: 'test', symbol: 'TEST:BTC', timestamp: 1000, receivedAt: 1000 },
      payload: {
        interval: '1h' as Interval,
        open: 100 + i - 1,
        high: 100 + i + 1,
        low: 100 + i - 2,
        close: 100 + i,
        volume: 100,
      },
    })),
    {
      type: 'candle' as const,
      meta: { source: 'test', symbol: 'TEST:BTC', timestamp: 1000, receivedAt: 1000 },
      payload: {
        interval: '1h' as Interval,
        open: 104,
        high: 106,
        low: 103,
        close: 105,
        volume: 300,
      },
    },
  ]

  beforeEach(() => {
    mockPlugin = {
      id: 'test',
      availableSymbols: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
      subscribe: vi.fn(),
      unsubscribe: vi.fn(),
      fetchHistorical: vi.fn(),
    }
  })

  it('TLS 握手失败后重试，扫描继续完成', async () => {
    vi.mocked(mockPlugin.fetchHistorical)
      .mockRejectedValueOnce(new Error('TLS 握手失败: read ECONNRESET'))
      .mockResolvedValueOnce(enoughCandles())

    const result = await performScan(mockPlugin, {
      symbols: ['TEST:BTC'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    })

    expect(result.matched).toHaveLength(1)
    expect(mockPlugin.fetchHistorical).toHaveBeenCalledTimes(2)
  })

  it('代理连接失败后重试，扫描继续完成', async () => {
    vi.mocked(mockPlugin.fetchHistorical)
      .mockRejectedValueOnce(new Error('代理连接失败: connect ECONNREFUSED'))
      .mockResolvedValueOnce(enoughCandles())

    const result = await performScan(mockPlugin, {
      symbols: ['TEST:BTC'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    })

    expect(result.matched).toHaveLength(1)
  })

  it('fetch 网络错误后重试，扫描继续完成', async () => {
    vi.mocked(mockPlugin.fetchHistorical)
      .mockRejectedValueOnce(new Error('fetch failed'))
      .mockResolvedValueOnce(enoughCandles())

    const result = await performScan(mockPlugin, {
      symbols: ['TEST:BTC'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    })

    expect(result.matched).toHaveLength(1)
  })

  it('重试耗尽后仍失败，向上抛出错误', { timeout: 15000 }, async () => {
    vi.mocked(mockPlugin.fetchHistorical)
      .mockRejectedValue(new Error('TLS 握手失败: read ECONNRESET'))

    await expect(
      performScan(mockPlugin, {
        symbols: ['TEST:BTC'],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
      }),
    ).rejects.toThrow('TLS 握手失败')
  })

  it('非可重试错误（API 业务错误）不重试', async () => {
    vi.mocked(mockPlugin.fetchHistorical)
      .mockRejectedValue(new Error('OKX API error 30001: Invalid symbol'))

    await expect(
      performScan(mockPlugin, {
        symbols: ['TEST:BTC'],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
      }),
    ).rejects.toThrow('OKX API error')

    expect(mockPlugin.fetchHistorical).toHaveBeenCalledTimes(1)
  })
})

class MockPlugin implements DataSourcePlugin {
  id = 'mock'
  availableSymbols = vi.fn()
  connect = vi.fn()
  disconnect = vi.fn()
  subscribe = vi.fn()
  unsubscribe = vi.fn()
  fetchHistorical = vi.fn()

  constructor(config: { candles: MarketDataEvent[] }) {
    vi.mocked(this.fetchHistorical).mockResolvedValue(config.candles)
  }
}

function makeCandles(
  count: number,
  opts: { close: number; volume?: number },
): MarketDataEvent[] {
  const volume = opts.volume ?? 1000
  const startClose = opts.close - 20
  return Array.from({ length: count }, (_, i) => {
    const close = startClose + (opts.close - startClose) * ((i + 1) / count)
    return {
      type: 'candle',
      meta: { source: 'mock', symbol: 'TEST:A', timestamp: 1000 + i, receivedAt: 1000 + i },
      payload: {
        interval: '1d' as Interval,
        open: close - 1,
        high: close + 1,
        low: close - 2,
        close,
        volume,
      },
    }
  })
}

describe('performScanStreamed', () => {
  it('每个 symbol 扫描后都调用 onProgress', async () => {
    const plugin = new MockPlugin({
      candles: makeCandles(200, { close: 55 }),
    })

    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const emitter = { onProgress, onMatched }

    await performScanStreamed(plugin, {
      symbols: ['TEST:A', 'TEST:B', 'TEST:C'],
      interval: '1d',
      from: 100,
      to: 200,
      rules: [{ type: 'rsi', params: {} }],
    }, emitter)

    expect(onProgress).toHaveBeenCalledTimes(3)
    expect(onProgress).toHaveBeenNthCalledWith(1, {
      scanned: 1, total: 3, matched: 0, percent: 33,
    })
    expect(onProgress).toHaveBeenNthCalledWith(2, {
      scanned: 2, total: 3, matched: 0, percent: 67,
    })
    expect(onProgress).toHaveBeenNthCalledWith(3, {
      scanned: 3, total: 3, matched: 0, percent: 100,
    })
  })

  it('匹配时调用 onMatched', async () => {
    const plugin = new MockPlugin({
      candles: makeCandles(200, { close: 75 }),
    })

    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const emitter = { onProgress, onMatched }

    await performScanStreamed(plugin, {
      symbols: ['TEST:A'],
      interval: '1d',
      from: 100,
      to: 200,
      rules: [{ type: 'rsi', params: { max: 30 } }],
    }, emitter)

    expect(onMatched).toHaveBeenCalledTimes(1)
    expect(onMatched).toHaveBeenCalledWith(
      expect.objectContaining({ symbol: 'TEST:A' }),
    )
  })
})
