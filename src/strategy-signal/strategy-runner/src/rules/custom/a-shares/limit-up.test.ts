import { describe, it, expect } from 'vitest'
import type { Candle } from '@hon/edgeloop-types'
import { limitUpRule } from './limit-up'

function mc(overrides: Partial<Candle>): Candle {
  return { open: 0, high: 0, low: 0, close: 0, volume: 0, timestamp: 0, interval: '1D' as any, ...overrides } as Candle
}

function ctx(symbol?: string) {
  return { symbol, compute: () => { throw new Error('unused') }, evaluateRule: () => null }
}

describe('limit-up rule', () => {
  it('收盘封板 → 返回信号', () => {
    const candles = [
      mc({ close: 10.00 }),
      mc({ high: 11.00, close: 11.00 }),
    ]
    const r = limitUpRule.evaluate(candles, { mode: 'close' }, ctx('PYTDX:600519'))
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('涨停价=11.00')
    expect(r!.evidence).toContain('10.00%')
  })

  it('盘中触及但收盘炸板 → touch 通过, close 不通过', () => {
    const candles = [
      mc({ close: 25.32 }),
      mc({ high: 27.85, close: 26.88 }),
    ]
    const rTouch = limitUpRule.evaluate(candles, { mode: 'touch' }, ctx('PYTDX:600667'))
    expect(rTouch).not.toBeNull()

    const rClose = limitUpRule.evaluate(candles, { mode: 'close' }, ctx('PYTDX:600667'))
    expect(rClose).toBeNull()
  })

  it('创业板 20% 涨停', () => {
    const candles = [
      mc({ close: 10.00 }),
      mc({ high: 12.00, close: 12.00 }),
    ]
    const r = limitUpRule.evaluate(candles, { mode: 'close' }, ctx('PYTDX:300750'))
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('20.00%')
  })

  it('未触及涨停 → null', () => {
    const candles = [
      mc({ close: 10.00 }),
      mc({ high: 10.99, close: 10.50 }),
    ]
    const r = limitUpRule.evaluate(candles, { mode: 'touch' }, ctx('PYTDX:600519'))
    expect(r).toBeNull()
  })

  it('不足 2 根 K 线 → null', () => {
    const r = limitUpRule.evaluate([mc({ high: 11.00 })], {}, ctx('PYTDX:600519'))
    expect(r).toBeNull()
  })

  it('无 symbol → null', () => {
    const candles = [mc({ close: 10.00 }), mc({ high: 11.00, close: 11.00 })]
    const r = limitUpRule.evaluate(candles, {}, ctx())
    expect(r).toBeNull()
  })

  it('前收 ≤ 0 → null', () => {
    const candles = [mc({ close: 0 }), mc({ high: 11.00 })]
    const r = limitUpRule.evaluate(candles, {}, ctx('PYTDX:600519'))
    expect(r).toBeNull()
  })

  it('实际涨停涨幅基于四舍五入后的价格', () => {
    // 前收 9.99，主板 10%，理论涨停 10.989 → round=10.99，实际涨幅=(10.99-9.99)/9.99≈10.01%
    const candles = [
      mc({ close: 9.99 }),
      mc({ high: 10.99, close: 10.99 }),
    ]
    const r = limitUpRule.evaluate(candles, { mode: 'close' }, ctx('PYTDX:600000'))
    expect(r).not.toBeNull()
    expect(r!.evidence).toContain('涨停价=10.99')
    expect(r!.evidence).toContain('%')
  })
})
