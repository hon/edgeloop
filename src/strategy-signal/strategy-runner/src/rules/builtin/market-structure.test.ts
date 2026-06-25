import { describe, it, expect } from 'vitest'
import { marketStructureRule } from './market-structure'
import type { Candle } from '@hon/edgeloop-types'

/**
 * 构造一根 K 线，仅 close 不同，其余字段为占位值。
 */
function mc(close: number): Candle {
  return {
    interval: '1h' as any,
    open: close,
    high: close + 0.5,
    low: close - 0.5,
    close,
    volume: 1000,
  }
}

/**
 * 构造测试用 RuleContext（仅需满足 Rule 接口契约）。
 */
function makeCtx() {
  return {
    compute(_id: string, _candles: Candle[], _params: Record<string, unknown>) {
      throw new Error('market-structure rule does not use ctx.compute')
    },
  }
}

describe('market-structure rule', () => {
  it('上升趋势时返回 LONG', () => {
    const candles: Candle[] = []
    for (let i = 0; i < 14; i++) candles.push(mc(i % 2 ? 102 : 98))
    candles.push(mc(50))
    candles.push(mc(48))
    candles.push(mc(140))
    candles.push(mc(70))
    candles.push(mc(180))
    candles.push(mc(100))
    candles.push(mc(210))

    const result = marketStructureRule.evaluate(candles, { baseAtrMult: 1.0 }, makeCtx())
    expect(result).not.toBeNull()
    expect(result!.value).toBeGreaterThan(0)
    expect(result!.confidence).toBeGreaterThan(0)
    expect(result!.evidence).toContain('上升趋势')
  })

  it('数据不足时返回 null', () => {
    const candles = Array.from({ length: 17 }, (_, i) => mc(100 + i))
    const result = marketStructureRule.evaluate(candles, {}, makeCtx())
    expect(result).toBeNull()
  })

  it('无有效数据时返回 null', () => {
    const candles = [mc(100), mc(101)]
    const result = marketStructureRule.evaluate(candles, {}, makeCtx())
    expect(result).toBeNull()
  })
})
