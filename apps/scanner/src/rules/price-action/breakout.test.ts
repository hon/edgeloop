import type { Candle } from '@hon/trading-agents-types'
import { describe, expect, it } from 'vitest'
import { breakoutRule } from './breakout'

function makeCandle(high: number, low: number, close: number): Candle {
  return {
    interval: '1h' as any,
    open: (high + low) / 2,
    high,
    low,
    close,
    volume: 100,
  }
}

describe('breakout', () => {
  it('should match when close breaks above lookback high', () => {
    const candles: Candle[] = [
      ...Array.from({ length: 20 }, (_, i) =>
        makeCandle(90 + (i % 10), 85 + (i % 10), 88 + (i % 10)),
      ),
      makeCandle(105, 95, 102),
    ]
    const result = breakoutRule.evaluate(candles, { lookback: 20 })
    expect(result).not.toBeNull()
    expect(result).toContain('102')
  })

  it('should return null when close does not break out', () => {
    const candles: Candle[] = [
      ...Array.from({ length: 20 }, (_, i) =>
        makeCandle(90 + (i % 10), 85 + (i % 10), 88 + (i % 10)),
      ),
      makeCandle(99, 90, 95),
    ]
    const result = breakoutRule.evaluate(candles, { lookback: 20 })
    expect(result).toBeNull()
  })

  it('should return null when candles are too few', () => {
    const candles: Candle[] = Array.from({ length: 5 }, (_, i) =>
      makeCandle(100 + i, 90 + i, 95 + i),
    )
    const result = breakoutRule.evaluate(candles, { lookback: 20 })
    expect(result).toBeNull()
  })

  it('should use default lookback of 20 when not specified', () => {
    const candles: Candle[] = [
      ...Array.from({ length: 20 }, (_, i) =>
        makeCandle(90 + (i % 10), 85 + (i % 10), 88 + (i % 10)),
      ),
      makeCandle(105, 95, 102),
    ]
    const result = breakoutRule.evaluate(candles, { params: {} } as any)
    expect(result).not.toBeNull()
  })
})
