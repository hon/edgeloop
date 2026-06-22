import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const emaIndicator: Indicator = {
  id: 'ema',
  name: '指数移动平均',
  description: 'EMA(close, period)',
  compute(candles, params) {
    const period = (params.period as number) ?? 20
    const k = 2 / (period + 1)
    const values: number[] = [candles[0]?.close ?? 0]
    for (let i = 1; i < candles.length; i++) {
      values.push(candles[i].close * k + values[i - 1] * (1 - k))
    }
    return { indicatorId: 'ema', values, latest: values[values.length - 1] }
  },
}
