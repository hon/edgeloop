import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const volumeIndicator: Indicator = {
  id: 'volume',
  name: '成交量统计',
  description: 'Volume SMA + 相对变化率',
  compute(candles, params) {
    const period = (params.period as number) ?? 10
    const values: number[] = []
    for (let i = period - 1; i < candles.length; i++) {
      const avg = candles.slice(i - period + 1, i + 1).reduce((s, c) => s + c.volume, 0) / period
      values.push(candles[i].volume / (avg || 1))
    }
    return { indicatorId: 'volume', values, latest: values[values.length - 1] ?? NaN }
  },
}
