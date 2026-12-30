import { describe, it, expect } from 'vitest'
import { bosRule } from './bos'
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
 * 构造测试用 RuleContext（bos 规则不使用 ctx.compute）。
 */
function makeCtx() {
  return {
    compute(_id: string, _candles: Candle[], _params: Record<string, unknown>) {
      throw new Error('bos rule does not use ctx.compute')
    },
    evaluateRule: () => null,
  }
}

describe('bos rule', () => {
  it('摆动点不足时返回 null', () => {
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 + i))
    const result = bosRule.evaluate(candles, {}, makeCtx())
    expect(result).toBeNull()
  })

  it('无结构破坏时返回 null', () => {
    // 使用高倍 baseAtrMult 抑制摆动点生成
    const candles = Array.from({ length: 30 }, (_, i) => mc(100 + (i % 3 ? 1 : -1)))
    const result = bosRule.evaluate(candles, { baseAtrMult: 5.0 }, makeCtx())
    expect(result).toBeNull()
  })

  it('数据不足时返回 null', () => {
    const candles = [mc(100), mc(101)]
    const result = bosRule.evaluate(candles, {}, makeCtx())
    expect(result).toBeNull()
  })

  it('非法参数时返回 null', () => {
    const candles = Array.from({ length: 30 }, (_, i) => mc(100 + i))
    const result = bosRule.evaluate(candles, { period: -1 }, makeCtx())
    expect(result).toBeNull()
  })
})
