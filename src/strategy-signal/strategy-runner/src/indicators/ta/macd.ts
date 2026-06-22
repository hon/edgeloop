import type { Candle } from '@hon/edgeloop-types'
import type { Indicator } from '../types'

function ema(data: number[], period: number): number[] {
  const k = 2 / (period + 1)
  const result: number[] = [data[0]]
  for (let i = 1; i < data.length; i++) {
    result.push(data[i] * k + result[i - 1] * (1 - k))
  }
  return result
}

export const macdIndicator: Indicator = {
  id: 'macd',
  name: 'MACD',
  description: 'MACD(fast=12, slow=26, signal=9) — DIF/DEA/柱',
  compute(candles, params) {
    const fast = (params.fast as number) ?? 12
    const slow = (params.slow as number) ?? 26
    const signal = (params.signal as number) ?? 9
    const closes = candles.map(c => c.close)

    if (closes.length < slow + signal) {
      return { indicatorId: 'macd', values: [], latest: NaN }
    }

    const emaFast = ema(closes, fast)
    const emaSlow = ema(closes, slow)
    const dif: number[] = []
    for (let i = 0; i < closes.length; i++) {
      dif.push(emaFast[i] - emaSlow[i])
    }
    const dea = ema(dif, signal)
    const histogram: number[] = []
    for (let i = 0; i < dif.length; i++) {
      histogram.push((dif[i] - (dea[i] ?? dea[dea.length - 1])) * 2)
    }
    return { indicatorId: 'macd', values: histogram, latest: histogram[histogram.length - 1] }
  },
}
