import type { Candle } from '@hon/trading-agents-types'
import { describe, expect, it } from 'vitest'
import { bollingerRule } from './bollinger'

function makeCandle(close: number): Candle {
  return {
    interval: '1h' as any,
    open: close - 1,
    high: close + 2,
    low: close - 2,
    close,
    volume: 1000,
  }
}

describe('bollinger', () => {
  it('should match breakout_upper when close is above upper band', () => {
    // 超窄震荡后急涨 → 价格脱离布林带上轨
    const candles = [
      ...Array.from({ length: 25 }, (_, i) => makeCandle(100 + Math.sin(i * 0.5) * 0.5)),
      ...Array.from({ length: 10 }, (_, i) => makeCandle(100 + Math.sin(i * 0.5) * 0.5)),
      // 最后一天跳空暴涨
      makeCandle(135),
    ]
    const result = bollingerRule.evaluate(candles, { signal: 'breakout_upper' })
    expect(result).not.toBeNull()
    expect(result).toContain('布林')
    expect(result).toContain('上轨')
  })

  it('should match breakout_lower when close is below lower band', () => {
    // 超窄震荡后急跌
    const candles = [
      ...Array.from({ length: 25 }, (_, i) => makeCandle(100 + Math.sin(i * 0.5) * 0.5)),
      ...Array.from({ length: 10 }, (_, i) => makeCandle(100 + Math.sin(i * 0.5) * 0.5)),
      // 最后一天跳空暴跌
      makeCandle(65),
    ]
    const result = bollingerRule.evaluate(candles, { signal: 'breakout_lower' })
    expect(result).not.toBeNull()
    expect(result).toContain('布林')
    expect(result).toContain('下轨')
  })

  it('should match squeeze when bandwidth is below threshold', () => {
    // 窄幅震荡 → bandwidth 很小
    const candles = Array.from({ length: 40 }, (_, i) => makeCandle(100 + Math.sin(i * 0.5) * 0.5))
    const result = bollingerRule.evaluate(candles, { signal: 'squeeze', bandwidthThreshold: 0.02 })
    expect(result).not.toBeNull()
    expect(result).toContain('布林')
    expect(result).toContain('收窄')
  })

  it('should return null when candles array is too short', () => {
    const result = bollingerRule.evaluate([makeCandle(100)], { signal: 'breakout_upper' })
    expect(result).toBeNull()
  })

  it('should return null for breakout_upper when price is inside bands', () => {
    const candles = Array.from({ length: 40 }, (_, i) => makeCandle(100 + Math.sin(i * 0.5) * 3))
    const result = bollingerRule.evaluate(candles, { signal: 'breakout_upper' })
    expect(result).toBeNull()
  })

  it('should accept custom period and stddev multiplier', () => {
    const candles = [
      ...Array.from({ length: 30 }, (_, i) => makeCandle(100 + Math.sin(i * 0.5) * 3)),
      ...Array.from({ length: 10 }, (_, i) => makeCandle(110 + i * 2)),
    ]
    const result = bollingerRule.evaluate(candles, {
      signal: 'breakout_upper',
      period: 10,
      stddev: 1.5,
    })
    expect(result).not.toBeNull()
  })
})
