import type { Candle } from '@hon/trading-agents-types'
import type { ScanRule } from '../types'

/**
 * 突破规则：最新收盘价突破过去 N 根 K 线的最高点。
 */
export const breakoutRule: ScanRule = {
  id: 'breakout',
  name: '突破',
  description: '收盘价突破过去 N 根 K 线最高点',

  evaluate(candles: Candle[], params: Record<string, unknown>): string | null {
    const lookback = Number(params.lookback) || 20

    if (candles.length < lookback + 1) return null

    const latest = candles[candles.length - 1]
    const prevCandles = candles.slice(candles.length - 1 - lookback, candles.length - 1)
    const highest = Math.max(...prevCandles.map((c) => c.high))

    if (latest.close > highest) {
      return `收盘价 ${latest.close} 突破过去 ${lookback} 根 K 线最高点 ${highest}`
    }

    return null
  },
}
