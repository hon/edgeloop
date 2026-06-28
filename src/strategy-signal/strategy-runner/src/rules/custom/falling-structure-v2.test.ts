import { describe, it, expect } from 'vitest'
import { fallingStructureV2Rule } from './falling-structure-v2'
import type { Candle } from '@hon/edgeloop-types'
import type { RuleContext } from '../types'
import type { FactorValue } from '../../core/types'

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

function bullish(v = 0.6): FactorValue {
  return { factorId: 'market-structure-v2', value: v, confidence: 0.7, evidence: 'HH/HL=4', params: {}, timestamp: 0 }
}

function bearish(): FactorValue {
  return { factorId: 'market-structure-v2', value: -0.6, confidence: 0.7, evidence: 'LH/LL=4', params: {}, timestamp: 0 }
}

function neutral(): FactorValue {
  return { factorId: 'market-structure-v2', value: 0, confidence: 0, evidence: '震荡', params: {}, timestamp: 0 }
}

const candles: Candle[] = [
  { interval: '1h' as any, open: 98, high: 100, low: 97, close: 99, volume: 1000 },
  { interval: '1h' as any, open: 99, high: 102, low: 98, close: 101, volume: 1000 },
  { interval: '1h' as any, open: 101, high: 105, low: 100, close: 104, volume: 1000 },
]

describe('falling-structure-v2', () => {
  it('下降趋势 → 通过', () => {
    expect(fallingStructureV2Rule.evaluate(candles, {}, mockCtx(bearish()))).not.toBeNull()
  })

  it('上升趋势 → null', () => {
    expect(fallingStructureV2Rule.evaluate(candles, {}, mockCtx(bullish()))).toBeNull()
  })

  it('震荡 → null', () => {
    expect(fallingStructureV2Rule.evaluate(candles, {}, mockCtx(neutral()))).toBeNull()
  })

  it('无信号 → null', () => {
    expect(fallingStructureV2Rule.evaluate(candles, {}, mockCtx(null))).toBeNull()
  })
})
