import type { Candle } from '@hon/trading-agents-types'
import type { ScanRule } from '../types'

export const volumeSpikeRule: ScanRule = {
  id: 'volume_spike',
  name: '放量',
  description: '成交量超过前 N 根均值的倍数',

  evaluate(candles: Candle[], params: Record<string, unknown>): string | null {
    if (candles.length < 2) return null

    const threshold = Number(params.threshold) || 2.0
    const windowSize = Number(params.window) || 10
    if (candles.length - 1 < windowSize) return null

    const latest = candles[candles.length - 1]
    const prevCandles = candles.slice(candles.length - 1 - windowSize, candles.length - 1)
    const avgVolume = prevCandles.reduce((sum, c) => sum + c.volume, 0) / prevCandles.length

    if (avgVolume === 0) return null

    const ratio = latest.volume / avgVolume
    if (ratio >= threshold) {
      return `成交量 ${latest.volume} 是前 ${windowSize} 根均值 ${avgVolume.toFixed(2)} 的 ${ratio.toFixed(2)} 倍`
    }

    return null
  },
}
