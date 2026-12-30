import { describe, it, expect } from 'vitest'
import { interval, type Candle } from '@hon/edgeloop-types'
import { priceRangeRule } from './price-range'

function mc(overrides: Partial<Candle>): Candle {
  return { open: 0, high: 0, low: 0, close: 0, volume: 0, interval: interval('1D'), ...overrides }
}

const ctx = {
  compute: () => { throw new Error('unused') },
  evaluateRule: () => null,
}

describe('price-range rule', () => {
  it('价格在区间内 → 返回信号', () => {
    const candles = [mc({ close: 25.00 })]
    const r = priceRangeRule.evaluate(candles, { minPrice: 10, maxPrice: 50 }, ctx)
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('25.00元')
  })

  it('价格低于下限 → null', () => {
    const candles = [mc({ close: 5.00 })]
    const r = priceRangeRule.evaluate(candles, { minPrice: 10, maxPrice: 50 }, ctx)
    expect(r).toBeNull()
  })

  it('价格高于上限 → null', () => {
    const candles = [mc({ close: 60.00 })]
    const r = priceRangeRule.evaluate(candles, { minPrice: 10, maxPrice: 50 }, ctx)
    expect(r).toBeNull()
  })

  it('不足 1 根 K 线 → null', () => {
    const r = priceRangeRule.evaluate([], {}, ctx)
    expect(r).toBeNull()
  })

  it('默认参数（0~100）正常工作', () => {
    const candles = [mc({ close: 50.00 })]
    const r = priceRangeRule.evaluate(candles, {}, ctx)
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('50.00元')
  })
})
