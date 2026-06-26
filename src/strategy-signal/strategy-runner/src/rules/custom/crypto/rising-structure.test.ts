import { describe, it, expect } from 'vitest'
import { risingStructureRule } from './rising-structure'
import type { Candle } from '@hon/edgeloop-types'
import type { RuleContext } from '../../types'
import type { FactorValue } from '../../../core/types'

function mockCtx(marketStructureResult: FactorValue | null): RuleContext {
  return {
    evaluateRule(_ruleId: string, _candles: Candle[], _params: Record<string, unknown>): FactorValue | null {
      return marketStructureResult
    },
    compute(_indicatorId: string, _candles: Candle[], _params: Record<string, unknown>) {
      throw new Error('should not be called')
    },
  }
}

function makeUptrendResult(value = 0.6): FactorValue {
  return {
    factorId: 'market-structure',
    value,
    confidence: 0.6,
    evidence: '看多:4, 看空:1，最近5个结构点',
    params: { period: 14, baseAtrMult: 1.5, minPoints: 4 },
    timestamp: Date.now(),
  }
}

function makeDowntrendResult(value = -0.6): FactorValue {
  return {
    factorId: 'market-structure',
    value,
    confidence: 0.6,
    evidence: '看多:1, 看空:4，最近5个结构点',
    params: { period: 14, baseAtrMult: 1.5, minPoints: 4 },
    timestamp: Date.now(),
  }
}

function makeRangeResult(): FactorValue {
  return {
    factorId: 'market-structure',
    value: 0,
    confidence: 0,
    evidence: '震荡区间（看多:2, 看空:2，最近4个结构点）',
    params: { period: 14, baseAtrMult: 1.5, minPoints: 4 },
    timestamp: Date.now(),
  }
}

const dummyCandles: Candle[] = [{
  interval: '1h' as any,
  open: 100,
  high: 110,
  low: 90,
  close: 105,
  volume: 1000,
}]

describe('rising-structure rule', () => {
  it('上升趋势时返回上升结构信号', () => {
    const ctx = mockCtx(makeUptrendResult())
    const result = risingStructureRule.evaluate(dummyCandles, {}, ctx)
    expect(result).not.toBeNull()
    expect(result!.value).toBeGreaterThan(0)
    expect(result!.factorId).toBe('rising-structure')
    expect(result!.evidence).toContain('HH/HL')
  })

  it('下降趋势时返回 null', () => {
    const ctx = mockCtx(makeDowntrendResult())
    expect(risingStructureRule.evaluate(dummyCandles, {}, ctx)).toBeNull()
  })

  it('震荡区间时返回 null', () => {
    const ctx = mockCtx(makeRangeResult())
    expect(risingStructureRule.evaluate(dummyCandles, {}, ctx)).toBeNull()
  })

  it('market-structure 数据不足时返回 null', () => {
    const ctx = mockCtx(null)
    expect(risingStructureRule.evaluate(dummyCandles, {}, ctx)).toBeNull()
  })
})
