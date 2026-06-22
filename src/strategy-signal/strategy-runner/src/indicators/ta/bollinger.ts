import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const bollingerIndicator: Indicator = {
  id: 'bollinger',
  name: '布林带',
  description: 'Bollinger(period=20, stddev=2) — 上轨值',
  compute(candles, params) {
    const period = (params.period as number) ?? 20
    const stddevMul = (params.stddev as number) ?? 2
    const values: number[] = []
    for (let i = period - 1; i < candles.length; i++) {
      const slice = candles.slice(i - period + 1, i + 1)
      const mean = slice.reduce((s, c) => s + c.close, 0) / period
      const variance = slice.reduce((s, c) => s + (c.close - mean) ** 2, 0) / period
      values.push(mean + stddevMul * Math.sqrt(variance))
    }
    return { indicatorId: 'bollinger', values, latest: values[values.length - 1] ?? NaN }
  },
}
