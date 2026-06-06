import type { Candle } from '@hon/trading-agents-types'
import type { ScanRule } from '../types'

function sma(candles: Candle[], period: number): number[] {
  const result: number[] = []
  for (let i = 0; i < candles.length; i++) {
    if (i < period - 1) {
      result.push(NaN)
    } else {
      let sum = 0
      for (let j = i - period + 1; j <= i; j++) {
        sum += candles[j].close
      }
      result.push(sum / period)
    }
  }
  return result
}

export const maCrossRule: ScanRule = {
  id: 'ma_cross',
  name: '均线金叉',
  description: '快线 SMA 上穿慢线 SMA',

  evaluate(candles: Candle[], params: Record<string, unknown>): string | null {
    const fastPeriod = Number(params.fast) || 5
    const slowPeriod = Number(params.slow) || 20

    if (candles.length < slowPeriod + 1) return null

    const fastMA = sma(candles, fastPeriod)
    const slowMA = sma(candles, slowPeriod)

    const lastIdx = candles.length - 1
    const prevIdx = candles.length - 2

    if (
      Number.isNaN(fastMA[prevIdx]) ||
      Number.isNaN(slowMA[prevIdx]) ||
      Number.isNaN(fastMA[lastIdx]) ||
      Number.isNaN(slowMA[lastIdx])
    ) {
      return null
    }

    const crossed = fastMA[prevIdx] <= slowMA[prevIdx] && fastMA[lastIdx] > slowMA[lastIdx]

    if (crossed) {
      return `${fastPeriod} 日均线 (${fastMA[lastIdx].toFixed(2)}) 上穿 ${slowPeriod} 日均线 (${slowMA[lastIdx].toFixed(2)})`
    }

    return null
  },
}
