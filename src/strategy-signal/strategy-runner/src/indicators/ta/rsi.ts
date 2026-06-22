import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

export const rsiIndicator: Indicator = {
  id: 'rsi',
  name: '相对强弱指标',
  description: 'RSI(close, period=14)',
  compute(candles, params) {
    const period = (params.period as number) ?? 14
    const values: number[] = []

    if (candles.length < period + 1) {
      return { indicatorId: 'rsi', values, latest: NaN }
    }

    let avgGain = 0, avgLoss = 0
    for (let i = 1; i <= period; i++) {
      const diff = candles[i].close - candles[i - 1].close
      if (diff > 0) avgGain += diff
      else avgLoss -= diff
    }
    avgGain /= period
    avgLoss /= period

    const rsiValue = 100 - 100 / (1 + avgGain / (avgLoss || 1e-10))
    values.push(rsiValue)

    for (let i = period + 1; i < candles.length; i++) {
      const diff = candles[i].close - candles[i - 1].close
      const gain = diff > 0 ? diff : 0
      const loss = diff < 0 ? -diff : 0
      avgGain = (avgGain * (period - 1) + gain) / period
      avgLoss = (avgLoss * (period - 1) + loss) / period
      values.push(100 - 100 / (1 + avgGain / (avgLoss || 1e-10)))
    }

    return { indicatorId: 'rsi', values, latest: values[values.length - 1] }
  },
}
