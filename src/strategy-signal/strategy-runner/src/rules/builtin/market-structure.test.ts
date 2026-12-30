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
 * 构造测试用 RuleContext。emaValue 为 mock EMA 计算值。
 */
function makeCtx(emaValue?: number) {
  return {
    compute(id: string, _candles: Candle[], _params: Record<string, unknown>) {
      if (id === 'ema' && emaValue !== undefined) {
        return { indicatorId: id, values: [emaValue, emaValue, emaValue], latest: emaValue }
      }
      throw new Error(`unexpected compute: ${id}`)
    },
    evaluateRule: () => null,
  }
}

describe('market-structure rule', () => {
  it('上升趋势时返回 LONG（ATR 模式）', () => {
    const candles: Candle[] = []
    for (let i = 0; i < 14; i++) candles.push(mc(i % 2 ? 102 : 98))
    candles.push(mc(50))
    candles.push(mc(48))
    candles.push(mc(140))
    candles.push(mc(70))
    candles.push(mc(180))
    candles.push(mc(100))
    candles.push(mc(210))

    const result = marketStructureRule.evaluate(candles, { swingMode: 'atr', swingThreshold: 1.0, minSwingSpan: 1 }, makeCtx())
    expect(result).not.toBeNull()
    expect(result!.value).toBeGreaterThan(0)
    expect(result!.confidence).toBeGreaterThan(0)
    expect(result!.evidence).toContain('上升趋势')
  })

  it('EMA 过滤：价格 < EMA 时上升趋势降级为震荡', () => {
    const candles: Candle[] = []
    for (let i = 0; i < 14; i++) candles.push(mc(i % 2 ? 102 : 98))
    candles.push(mc(50))
    candles.push(mc(48))
    candles.push(mc(140))
    candles.push(mc(70))
    candles.push(mc(180))
    candles.push(mc(100))
    candles.push(mc(210))

    const result = marketStructureRule.evaluate(candles, {
      swingMode: 'atr', swingThreshold: 1.0, minSwingSpan: 1, emaPeriod: 20,
    }, makeCtx(300))
    expect(result).not.toBeNull()
    expect(result!.value).toBe(0)
    expect(result!.evidence).toContain('震荡区间')
  })

  it('EMA 确认：价格 > EMA 时上升趋势通过', () => {
    const candles: Candle[] = []
    for (let i = 0; i < 14; i++) candles.push(mc(i % 2 ? 102 : 98))
    candles.push(mc(50))
    candles.push(mc(48))
    candles.push(mc(140))
    candles.push(mc(70))
    candles.push(mc(180))
    candles.push(mc(100))
    candles.push(mc(210))

    const result = marketStructureRule.evaluate(candles, {
      swingMode: 'atr', swingThreshold: 1.0, minSwingSpan: 1, emaPeriod: 20,
    }, makeCtx(150))
    expect(result).not.toBeNull()
    expect(result!.value).toBeGreaterThan(0)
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
