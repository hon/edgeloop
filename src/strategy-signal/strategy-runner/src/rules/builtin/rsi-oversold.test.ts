import { describe, it, expect } from 'vitest'
import { rsiOversoldRule } from './rsi-oversold'
import type { Candle } from '@hon/edgeloop-types'
import { rsiIndicator } from '../../indicators/ta/rsi'

/**
 * 构造一根 K 线，仅 close 不同，其余字段为占位值。
 */
function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

/**
 * 构造测试用 RuleContext，直接调用 rsi indicator。
 */
function makeCtx() {
  return {
    compute(id: string, candles: Candle[], params: Record<string, unknown>) {
      if (id === 'rsi') return rsiIndicator.compute(candles, params)
      throw new Error(`Unknown indicator: ${id}`)
    },
    evaluateRule: () => null,
  }
}

describe('rsi-oversold rule', () => {
  it('RSI < 30 时返回 LONG signal', () => {
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 - i * 2))
    const result = rsiOversoldRule.evaluate(candles, { period: 14, threshold: 30 }, makeCtx())
    expect(result).not.toBeNull()
    expect(result!.value).toBeGreaterThan(0)
    expect(result!.confidence).toBeGreaterThan(0.5)
  })

  it('RSI > 30 时返回 null', () => {
    const candles = Array.from({ length: 16 }, (_, i) => mc(100 + Math.random() * 10))
    const result = rsiOversoldRule.evaluate(candles, { period: 14, threshold: 30 }, makeCtx())
    expect(result).toBeNull()
  })
})
