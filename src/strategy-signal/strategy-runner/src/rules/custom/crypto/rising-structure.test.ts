import { describe, it, expect } from 'vitest'
import { risingStructureRule } from './rising-structure'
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

function uptrend(v = 0.6): FactorValue {
  return { factorId: 'market-structure', value: v, confidence: 0.6, evidence: '看多:4,看空:1', params: {}, timestamp: 0 }
}

function downtrend(): FactorValue {
  return { factorId: 'market-structure', value: -0.6, confidence: 0.6, evidence: '看空:4,看多:1', params: {}, timestamp: 0 }
}

const candles: Candle[] = [
  { interval: '1h' as any, open: 98, high: 100, low: 97, close: 99, volume: 1000 },
  { interval: '1h' as any, open: 99, high: 102, low: 98, close: 101, volume: 1000 },
  { interval: '1h' as any, open: 101, high: 105, low: 100, close: 104, volume: 1000 },
]

describe('rising-structure（EMA20验证）', () => {
  it('上升趋势 + 价格 > EMA20 → 通过', () => {
    const r = risingStructureRule.evaluate(candles, {}, mockCtx(uptrend(), 100))
    expect(r).not.toBeNull()
    expect(r!.value).toBeGreaterThan(0)
    expect(r!.evidence).toContain('EMA20 上方')
  })

  it('上升趋势但价格 < EMA20 → null（反弹假信号）', () => {
    expect(risingStructureRule.evaluate(candles, {}, mockCtx(uptrend(), 110))).toBeNull()
  })

  it('下降趋势 → null', () => {
    expect(risingStructureRule.evaluate(candles, {}, mockCtx(downtrend(), 100))).toBeNull()
  })

  it('无 market-structure 信号 → null', () => {
    expect(risingStructureRule.evaluate(candles, {}, mockCtx(null, 100))).toBeNull()
  })
})
