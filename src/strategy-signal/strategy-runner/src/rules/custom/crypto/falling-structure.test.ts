import { describe, it, expect } from 'vitest'
import { fallingStructureRule } from './falling-structure'
import type { Candle } from '@hon/edgeloop-types'
import type { RuleContext } from '../../types'
import type { FactorValue, IndicatorResult } from '../../../core/types'

function mockCtx(msResult: FactorValue | null, emaValue: number): RuleContext {
  return {
    evaluateRule(ruleId: string, _c: Candle[], _p: Record<string, unknown>): FactorValue | null {
      return ruleId === 'market-structure' ? msResult : null
    },
    compute(indicatorId: string, _c: Candle[], _p: Record<string, unknown>): IndicatorResult {
      if (indicatorId === 'ema') return { values: [emaValue, emaValue, emaValue], params: {} }
      throw new Error(`unexpected: ${indicatorId}`)
    },
  }
}

function downtrend(v = -0.6): FactorValue {
  return { factorId: 'market-structure', value: v, confidence: 0.6, evidence: '看空:4,看多:1', params: {}, timestamp: 0 }
}

function uptrend(): FactorValue {
  return { factorId: 'market-structure', value: 0.6, confidence: 0.6, evidence: '看多:4,看空:1', params: {}, timestamp: 0 }
}

const candles: Candle[] = [
  { interval: '1h' as any, open: 102, high: 104, low: 101, close: 103, volume: 1000 },
  { interval: '1h' as any, open: 103, high: 104, low: 100, close: 101, volume: 1000 },
  { interval: '1h' as any, open: 101, high: 102, low: 98, close: 99, volume: 1000 },
]

describe('falling-structure（EMA20验证）', () => {
  it('下降趋势 + 价格 < EMA20 → 通过', () => {
    const r = fallingStructureRule.evaluate(candles, {}, mockCtx(downtrend(), 110))
    expect(r).not.toBeNull()
    expect(r!.value).toBeLessThan(0)
    expect(r!.evidence).toContain('EMA20 下方')
  })

  it('下降趋势但价格 > EMA20 → null（回调假信号）', () => {
    expect(fallingStructureRule.evaluate(candles, {}, mockCtx(downtrend(), 90))).toBeNull()
  })

  it('上升趋势 → null', () => {
    expect(fallingStructureRule.evaluate(candles, {}, mockCtx(uptrend(), 110))).toBeNull()
  })

  it('无 market-structure 信号 → null', () => {
    expect(fallingStructureRule.evaluate(candles, {}, mockCtx(null, 110))).toBeNull()
  })
})
