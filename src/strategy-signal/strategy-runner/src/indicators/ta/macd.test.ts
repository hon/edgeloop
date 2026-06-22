import { describe, it, expect } from 'vitest'
import { macdIndicator } from './macd'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

describe('MACD Indicator', () => {
  it('足够数据时返回 values', () => {
    const candles = Array.from({ length: 35 }, (_, i) => mc(100 + Math.sin(i * 0.1) * 5))
    const result = macdIndicator.compute(candles, { fast: 12, slow: 26, signal: 9 })
    expect(result.values.length).toBeGreaterThan(0)
    expect(typeof result.latest).toBe('number')
    expect(!isNaN(result.latest)).toBe(true)
  })

  it('不足数据时返回空', () => {
    const candles = Array.from({ length: 25 }, (_, i) => mc(100))
    const result = macdIndicator.compute(candles, { fast: 12, slow: 26, signal: 9 })
    expect(result.values).toHaveLength(0)
  })
})
