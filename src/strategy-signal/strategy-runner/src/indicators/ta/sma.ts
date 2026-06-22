import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const smaIndicator: Indicator = {
  id: 'sma',
  name: '简单移动平均',
  description: 'SMA(close, period)',
  compute(candles, params) {
    const period = (params.period as number) ?? 20
    const values: number[] = []

    for (let i = 0; i < candles.length; i++) {
      if (i < period - 1) continue
      let sum = 0
      for (let j = i - period + 1; j <= i; j++) {
        sum += candles[j].close
      }
      values.push(sum / period)
    }

    return {
      indicatorId: 'sma',
      values,
      latest: values.length > 0 ? values[values.length - 1] : NaN,
    }
  },
}
