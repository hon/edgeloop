import type { Candle } from '@hon/trading-agents-types'
import { describe, expect, it } from 'vitest'
import { rsiRule } from './rsi'

function makeCandle(close: number): Candle {
  return {
    interval: '1h' as any,
    open: close - 1,
    high: close + 1,
    low: close - 2,
    close,
    volume: 1000,
  }
}

describe('rsi', () => {
  // 构造持续上涨行情 → RSI 接近 100
  const uptrend = Array.from({ length: 50 }, (_, i) => makeCandle(100 + i))

  // 构造持续下跌行情 → RSI 接近 0
  const downtrend = Array.from({ length: 50 }, (_, i) => makeCandle(100 - i))

  // 构造震荡行情 → RSI 在中间
  const ranged = Array.from({ length: 50 }, (_, i) =>
    makeCandle(100 + Math.sin(i * 0.5) * 5),
  )

  it('should match when RSI is below min threshold (oversold)', () => {
    const result = rsiRule.evaluate(downtrend, { period: 14, min: 30 })
    expect(result).not.toBeNull()
    expect(result).toContain('RSI')
    expect(result).toContain('30')
  })

  it('should match when RSI is above max threshold (overbought)', () => {
    const result = rsiRule.evaluate(uptrend, { period: 14, max: 70 })
    expect(result).not.toBeNull()
    expect(result).toContain('RSI')
    expect(result).toContain('70')
  })

  it('should return null when RSI is between thresholds', () => {
    const result = rsiRule.evaluate(ranged, { period: 14, min: 30, max: 70 })
    expect(result).toBeNull()
  })

  it('should return null when candles array is too short', () => {
    const result = rsiRule.evaluate([makeCandle(100)], { period: 14 })
    expect(result).toBeNull()
  })

  it('should accept custom period', () => {
    const result = rsiRule.evaluate(downtrend, { period: 7, min: 40 })
    expect(result).not.toBeNull()
  })

  it('should return null when only min is set but RSI is above it', () => {
    const result = rsiRule.evaluate(uptrend, { period: 14, min: 80 })
    expect(result).toBeNull()
  })

  it('should return null when only max is set but RSI is below it', () => {
    const result = rsiRule.evaluate(downtrend, { period: 14, max: 30 })
    expect(result).toBeNull()
  })

  it('should use default period of 14 when not specified', () => {
    const result = rsiRule.evaluate(downtrend, { min: 20 })
    expect(result).not.toBeNull()
  })
})
