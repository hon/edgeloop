import { describe, it, expect } from 'vitest'
import { volumeSpikeRule } from './volume-spike'
import type { Candle } from '@hon/trading-agents-types'

function makeCandle(close: number, volume: number): Candle {
  return {
    interval: '1h' as any,
    open: close - 10,
    high: close + 5,
    low: close - 15,
    close,
    volume,
  }
}

describe('volume_spike', () => {
  const candles = [
    makeCandle(100, 100),  // 0
    makeCandle(101, 110),  // 1
    makeCandle(102, 90),   // 2
    makeCandle(103, 105),  // 3
    makeCandle(104, 95),   // 4
    makeCandle(105, 200),  // 5 — 放量（均值 100，2x）
  ]

  it('should match when volume exceeds threshold * average', () => {
    const result = volumeSpikeRule.evaluate(candles, { threshold: 1.5, window: 5 })
    expect(result).toBe('成交量 200 是前 5 根均值 100.00 的 2.00 倍')
  })

  it('should return null when volume is below threshold', () => {
    const result = volumeSpikeRule.evaluate(candles, { threshold: 3.0, window: 5 })
    expect(result).toBeNull()
  })

  it('should use default window of 10 when not specified', () => {
    // 只有 6 根 K 线，window=10 会用所有数据
    const result = volumeSpikeRule.evaluate(candles, { threshold: 1.5 })
    expect(result).toBeNull()
  })

  it('should return null when candles array is empty', () => {
    const result = volumeSpikeRule.evaluate([], { threshold: 1.5, window: 5 })
    expect(result).toBeNull()
  })
})
