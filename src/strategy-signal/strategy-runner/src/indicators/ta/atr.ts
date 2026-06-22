import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const atrIndicator: Indicator = {
  id: 'atr',
  name: '平均真实波幅',
  description: 'ATR(period=14)',
  compute(candles, params) {
    const period = (params.period as number) ?? 14
    const trs: number[] = []
    for (let i = 1; i < candles.length; i++) {
      const prev = candles[i - 1], curr = candles[i]
      trs.push(Math.max(curr.high - curr.low, Math.abs(curr.high - prev.close), Math.abs(curr.low - prev.close)))
    }
    if (trs.length < period) return { indicatorId: 'atr', values: [], latest: NaN }
    const values: number[] = [trs.slice(0, period).reduce((s, v) => s + v, 0) / period]
    for (let i = period; i < trs.length; i++) {
      values.push((values[values.length - 1] * (period - 1) + trs[i]) / period)
    }
    return { indicatorId: 'atr', values, latest: values[values.length - 1] }
  },
}
