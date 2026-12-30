import { describe, it, expect } from 'vitest'
import type { Candle } from '@hon/edgeloop-types'
import { priceGainRangeRule } from './price-gain-range'

function mc(overrides: Partial<Candle>): Candle {
  return { open: 0, high: 0, low: 0, close: 0, volume: 0, timestamp: 0, interval: '1D' as any, ...overrides } as Candle
}

const ctx = {
  compute: () => { throw new Error('unused') },
  evaluateRule: () => null,
}

describe('price-gain-range rule', () => {
  it('涨幅在区间内 → 返回信号', () => {
    const candles = [
      mc({ close: 10.00 }),
      mc({ close: 10.50 }), // 涨 5%
    ]
    const r = priceGainRangeRule.evaluate(candles, { minPercent: 3, maxPercent: 10 }, ctx)
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('5.00%')
  })

  it('涨幅低于下限 → null', () => {
    const candles = [
      mc({ close: 10.00 }),
      mc({ close: 10.10 }), // 涨 1%
    ]
    const r = priceGainRangeRule.evaluate(candles, { minPercent: 3, maxPercent: 10 }, ctx)
    expect(r).toBeNull()
  })

  it('涨幅高于上限 → null', () => {
    const candles = [
      mc({ close: 10.00 }),
      mc({ close: 12.00 }), // 涨 20%
    ]
    const r = priceGainRangeRule.evaluate(candles, { minPercent: 3, maxPercent: 10 }, ctx)
    expect(r).toBeNull()
  })

  it('不足 2 根 K 线 → null', () => {
    const r = priceGainRangeRule.evaluate([mc({ close: 10.00 })], { minPercent: 3, maxPercent: 10 }, ctx)
    expect(r).toBeNull()
  })

  it('前收为 0 → null', () => {
    const candles = [mc({ close: 0 }), mc({ close: 11.00 })]
    const r = priceGainRangeRule.evaluate(candles, { minPercent: 3, maxPercent: 10 }, ctx)
    expect(r).toBeNull()
  })
})
