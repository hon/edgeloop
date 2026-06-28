import { describe, it, expect } from 'vitest'
import type { Candle } from '@hon/edgeloop-types'
import { limitUpRule } from './limit-up'

function mc(overrides: Partial<Candle>): Candle {
  return { open: 0, high: 0, low: 0, close: 0, volume: 0, timestamp: 0, interval: '1D' as any, ...overrides } as Candle
}

function ctx(symbol: string) {
  return { symbol, compute: () => { throw new Error('unused') } }
}

describe('limit-up rule', () => {
  it('触及涨停板 → 返回信号', () => {
    const candles = [
      mc({ close: 10.00 }), // 前一日
      mc({ high: 11.00 }),  // 今日触及涨停
    ]
    const r = limitUpRule.evaluate(candles, {}, ctx('PYTDX:600519')) // 主板 10%
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('涨停价=11.00')
  })

  it('未触及涨停 → null', () => {
    const candles = [
      mc({ close: 10.00 }),
      mc({ high: 10.50 }),
    ]
    const r = limitUpRule.evaluate(candles, {}, ctx('PYTDX:600519'))
    expect(r).toBeNull()
  })

  it('创业板 20% 涨停', () => {
    const candles = [
      mc({ close: 10.00 }),
      mc({ high: 12.00 }), // 涨停价 = 12.00
    ]
    const r = limitUpRule.evaluate(candles, {}, ctx('PYTDX:300750'))
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('20%')
  })

  it('不足 2 根 K 线 → null', () => {
    const r = limitUpRule.evaluate([mc({ high: 11.00 })], {}, ctx('PYTDX:600519'))
    expect(r).toBeNull()
  })

  it('无 symbol → null', () => {
    const candles = [mc({ close: 10.00 }), mc({ high: 11.00 })]
    const r = limitUpRule.evaluate(candles, {}, {})
    expect(r).toBeNull()
  })

  it('前收 ≤ 0 → null', () => {
    const candles = [mc({ close: 0 }), mc({ high: 11.00 })]
    const r = limitUpRule.evaluate(candles, {}, ctx('PYTDX:600519'))
    expect(r).toBeNull()
  })
})
