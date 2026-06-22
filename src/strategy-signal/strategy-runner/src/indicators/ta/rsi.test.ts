import { describe, it, expect } from 'vitest'
import { rsiIndicator } from './rsi'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return {
    open: close,
    high: close,
    low: close,
    close,
    volume: 1000,
    timestamp: 0,
    interval: '1h' as any,
  } as Candle
}

describe('RSI Indicator', () => {
  it('全部上涨时 RSI ≈ 100', () => {
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 + i))
    const result = rsiIndicator.compute(candles, { period: 14 })
    expect(result.latest).toBeGreaterThan(90)
  })

  it('全部下跌时 RSI ≈ 0', () => {
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 - i))
    const result = rsiIndicator.compute(candles, { period: 14 })
    expect(result.latest).toBeLessThan(10)
  })

  it('不足 period+1 时返回空', () => {
    const candles = Array.from({ length: 14 }, (_, i) => mc(100 + i))
    const result = rsiIndicator.compute(candles, { period: 14 })
    expect(result.values).toHaveLength(0)
  })
})
