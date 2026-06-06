import { describe, it, expect } from 'vitest'
import { maCrossRule } from './ma-cross'
import type { Candle } from '@hon/trading-agents-types'

function makeCandle(close: number): Candle {
  return {
    interval: '1h' as any,
    open: close - 1,
    high: close + 2,
    low: close - 2,
    close,
    volume: 100,
  }
}

describe('ma_cross', () => {
  const candles: Candle[] = [
    // 15 根平盘 + 10 根走低，使 SMA5 < SMA20
    ...Array.from({ length: 15 }, () => makeCandle(100)),
    ...Array.from({ length: 10 }, (_, i) => makeCandle(99 - i)),
    // 4 根拉升，使 SMA5 在末尾上穿 SMA20
    ...Array.from({ length: 4 }, (_, i) => makeCandle(95 + i * 5)),
  ]

  it('should match when fast MA crosses above slow MA', () => {
    const result = maCrossRule.evaluate(candles, { fast: 5, slow: 20 })
    expect(result).not.toBeNull()
    expect(result).toContain('5')
    expect(result).toContain('20')
  })

  it('should return null when no cross occurs (all MA trending up but no cross)', () => {
    const uptrend: Candle[] = Array.from({ length: 30 }, (_, i) =>
      makeCandle(100 + i),
    )
    const result = maCrossRule.evaluate(uptrend, { fast: 5, slow: 20 })
    expect(result).toBeNull()
  })

  it('should return null when candles are too few for slow MA', () => {
    const short: Candle[] = Array.from({ length: 10 }, (_, i) =>
      makeCandle(100 + i),
    )
    const result = maCrossRule.evaluate(short, { fast: 5, slow: 20 })
    expect(result).toBeNull()
  })
})
