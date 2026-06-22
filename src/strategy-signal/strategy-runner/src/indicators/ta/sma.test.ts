import { describe, it, expect } from 'vitest'
import { smaIndicator } from './sma'
import type { Candle } from '@hon/edgeloop-types'

function makeCandle(close: number): Candle {
  return {
    open: close - 1,
    high: close + 1,
    low: close - 2,
    close,
    volume: 1000,
    timestamp: 0,
    interval: '1h' as any,
  } as Candle
}

describe('SMA Indicator', () => {
  it('计算 3 周期 SMA', () => {
    const candles = [makeCandle(10), makeCandle(20), makeCandle(30)]
    const result = smaIndicator.compute(candles, { period: 3 })
    expect(result.values).toHaveLength(1)
    expect(result.latest).toBeCloseTo(20, 5)
  })

  it('不足 period 时返回空数组', () => {
    const candles = [makeCandle(10), makeCandle(20)]
    const result = smaIndicator.compute(candles, { period: 5 })
    expect(result.values).toHaveLength(0)
    expect(result.latest).toBeNaN()
  })

  it('5 周期 SMA 正确计算', () => {
    const candles = [1, 2, 3, 4, 5].map(makeCandle)
    const result = smaIndicator.compute(candles, { period: 5 })
    expect(result.latest).toBeCloseTo(3, 5)
  })
})
