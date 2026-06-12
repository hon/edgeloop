import type { LocalDataStore } from '@hon/trading-agents/market-data'
import type { Interval, MarketDataEvent } from '@hon/trading-agents-types'
import { describe, expect, it, vi } from 'vitest'
import { performScan, performScanStreamed } from './scanner-service'
import './rules'

describe('performScan', () => {
  /** 创建一个 mock LocalDataStore */
  function mockStore() {
    return {
      query: vi.fn<LocalDataStore['query']>(),
      batch: vi.fn<LocalDataStore['batch']>(),
      getAvailableSymbols: vi.fn<LocalDataStore['getAvailableSymbols']>(),
      getSyncStatus: vi.fn<LocalDataStore['getSyncStatus']>(),
      close: vi.fn(),
    } as unknown as LocalDataStore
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
    const store = mockStore()
    vi.mocked(store.query).mockResolvedValue([
      ...Array.from({ length: 10 }, (_, i) => mockCandle(100 + i, 100)),
      mockCandle(105, 300),
    ])

    const result = await performScan(store, {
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
    const store = mockStore()
    vi.mocked(store.query).mockResolvedValue([
      ...Array.from({ length: 10 }, (_, i) => mockCandle(100 + i, 100)),
      mockCandle(105, 110),
    ])

    const result = await performScan(store, {
      symbols: ['TEST:BTC'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    })

    expect(result.matched).toHaveLength(0)
  })

  it('should throw on unknown rule type', async () => {
    const store = mockStore()
    vi.mocked(store.query).mockResolvedValue([mockCandle(100, 100)])

    await expect(
      performScan(store, {
        symbols: ['TEST:BTC'],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'nonexistent_rule', params: {} }],
      }),
    ).rejects.toThrow('Unknown rule type')
  })

  it('should handle multiple symbols', async () => {
    const store = mockStore()
    vi.mocked(store.query).mockResolvedValue([
      ...Array.from({ length: 10 }, (_, i) => mockCandle(100 + i, 100)),
      mockCandle(105, 300),
    ])

    const result = await performScan(store, {
      symbols: ['TEST:BTC', 'TEST:ETH'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    })

    expect(result.matched).toHaveLength(2)
  })
})

// ─── performScanStreamed ────────────────────────────────

function makeCandles(
  count: number,
  opts: { close: number; volume?: number },
): MarketDataEvent[] {
  const volume = opts.volume ?? 1000
  const startClose = opts.close - 20
  return Array.from({ length: count }, (_, i) => {
    const close = startClose + (opts.close - startClose) * ((i + 1) / count)
    return {
      type: 'candle' as const,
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
    const store = {
      query: vi.fn<LocalDataStore['query']>().mockResolvedValue(makeCandles(200, { close: 55 })),
    } as unknown as LocalDataStore

    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const emitter = { onProgress, onMatched }

    await performScanStreamed(store, {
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
    const store = {
      query: vi.fn<LocalDataStore['query']>().mockResolvedValue(makeCandles(200, { close: 75 })),
    } as unknown as LocalDataStore

    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const emitter = { onProgress, onMatched }

    await performScanStreamed(store, {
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
