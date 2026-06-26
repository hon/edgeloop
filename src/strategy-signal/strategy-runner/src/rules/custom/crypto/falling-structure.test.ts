import { describe, it, expect } from 'vitest'
import { fallingStructureRule } from './falling-structure'
import type { Candle } from '@hon/edgeloop-types'
import type { RuleContext } from '../../types'
import type { FactorValue } from '../../../core/types'

function mockCtx(msResult: FactorValue | null): RuleContext {
  return {
    evaluateRule(_r: string, _c: Candle[], _p: Record<string, unknown>): FactorValue | null {
      return msResult
    },
    compute(_i: string, _c: Candle[], _p: Record<string, unknown>) {
      throw new Error('should not be called')
    },
  }
}

function downtrend(v = -0.6): FactorValue {
  return { factorId: 'market-structure', value: v, confidence: 0.6, evidence: '看空:4,看多:1', params: {}, timestamp: 0 }
}

function uptrend(): FactorValue {
  return { factorId: 'market-structure', value: 0.6, confidence: 0.6, evidence: '看多:4,看空:1', params: {}, timestamp: 0 }
}

function range(): FactorValue {
  return { factorId: 'market-structure', value: 0, confidence: 0, evidence: '震荡', params: {}, timestamp: 0 }
}

const candles: Candle[] = [
  { interval: '1h' as any, open: 102, high: 104, low: 101, close: 103, volume: 1000 },
  { interval: '1h' as any, open: 103, high: 104, low: 100, close: 101, volume: 1000 },
  { interval: '1h' as any, open: 101, high: 102, low: 98, close: 99, volume: 1000 },
]

describe('falling-structure', () => {
  it('下降趋势 → 通过', () => {
    expect(fallingStructureRule.evaluate(candles, {}, mockCtx(downtrend()))).not.toBeNull()
  })

  it('上升趋势 → null', () => {
    expect(fallingStructureRule.evaluate(candles, {}, mockCtx(uptrend()))).toBeNull()
  })

  it('震荡 → null', () => {
    expect(fallingStructureRule.evaluate(candles, {}, mockCtx(range()))).toBeNull()
  })

  it('无信号 → null', () => {
    expect(fallingStructureRule.evaluate(candles, {}, mockCtx(null))).toBeNull()
  })
})
