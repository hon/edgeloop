import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { Interval, MarketDataEvent } from '@hon/trading-agents-types'
import { describe, expect, it, vi } from 'vitest'
import { performScan } from './scanner-service'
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
