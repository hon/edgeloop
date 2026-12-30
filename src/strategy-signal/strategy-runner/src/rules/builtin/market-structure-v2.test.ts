import { describe, it, expect } from 'vitest'
import { marketStructureV2Rule } from './market-structure-v2'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number, highDelta = 0.5, lowDelta = 0.5): Candle {
  return {
    interval: '1h' as any,
    open: close,
    high: close + highDelta,
    low: close - lowDelta,
    close,
    volume: 1000,
  }
}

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

describe('marketStructureV2Rule', () => {
  const baseCandles = Array.from({ length: 14 }, () => mc(100))

  it('无 CHoCH 时退化为全量分析（v1 模式）', () => {
    // 沿用 v1 测试的 working pattern
    const candles = [
      ...baseCandles,
      mc(50), mc(48),
      mc(140), mc(70),
      mc(180), mc(100),
      mc(210),
    ]

    const result = marketStructureV2Rule.evaluate(candles, {
      swingMode: 'atr', swingThreshold: 1.0, minSwingSpan: 1, minPoints: 4,
    }, makeCtx())

    expect(result).not.toBeNull()
    expect(result!.evidence).toContain('全量分析')
    expect(result!.value).toBeGreaterThan(0)
    expect(result!.evidence).toContain('上升趋势')
  })

  it('EMA 过滤降级为震荡保留', () => {
    const candles = [
      ...baseCandles,
      mc(50), mc(48),
      mc(140), mc(70),
      mc(180), mc(100),
      mc(210),
    ]

    const result = marketStructureV2Rule.evaluate(candles, {
      swingMode: 'atr', swingThreshold: 1.0, minSwingSpan: 1, minPoints: 4, emaPeriod: 20,
    }, makeCtx(300))

    expect(result).not.toBeNull()
    expect(result!.value).toBe(0)
    expect(result!.evidence).toContain('震荡区间')
  })

  it('数据不足时返回 null', () => {
    const candles = Array.from({ length: 17 }, (_, i) => mc(100 + i))
    const result = marketStructureV2Rule.evaluate(candles, {}, makeCtx())
    expect(result).toBeNull()
  })

  it('参数非法时返回 null', () => {
    const candles = Array.from({ length: 30 }, () => mc(100))
    const result = marketStructureV2Rule.evaluate(candles, { period: -1 }, makeCtx())
    expect(result).toBeNull()
  })
})
