import { describe, it, expect } from 'vitest'
import { bollingerIndicator } from './bollinger'
import { emaIndicator } from './ema'
import { atrIndicator } from './atr'
import { volumeIndicator } from './volume'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number, high?: number, low?: number, volume?: number): Candle {
  return {
    open: close - 0.5, high: high ?? close + 0.5, low: low ?? close - 0.5,
    close, volume: volume ?? 1000, timestamp: 0, interval: '1h' as any,
  } as Candle
}

describe('Bollinger', () => {
  it('足够数据时返回上轨', () => {
    const candles = Array.from({ length: 21 }, (_, i) => mc(100 + i * 0.1))
    const result = bollingerIndicator.compute(candles, { period: 20, stddev: 2 })
    expect(result.values.length).toBe(2)
    expect(result.latest).toBeGreaterThan(100)
  })
})

describe('EMA', () => {
  it('10 周期 EMA 计算正确', () => {
    const closes = [22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]
    const candles = closes.map(c => mc(c))
    const result = emaIndicator.compute(candles, { period: 10 })
    expect(result.values.length).toBe(closes.length)
    expect(result.latest).toBeGreaterThan(25)
  })
})

describe('ATR', () => {
  it('14 周期 ATR > 0', () => {
    const candles = Array.from({ length: 15 }, (_, i) => mc(100, 102 + i, 98 - i))
    const result = atrIndicator.compute(candles, { period: 14 })
    expect(result.latest).toBeGreaterThan(0)
  })
})

describe('Volume', () => {
  it('成交量比率 > 0', () => {
    const candles = Array.from({ length: 20 }, (_, i) => mc(100, 101, 99, 1000 + i * 100))
    const result = volumeIndicator.compute(candles, { period: 10 })
    expect(result.latest).toBeGreaterThan(0)
  })
})
