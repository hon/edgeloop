import type { Rule } from '../../types'

/**
 * 涨幅区间规则——检测日涨幅是否在指定区间内。
 *
 * 日涨幅 = (今收 - 前收) / 前收 × 100
 *
 * @param params.minPercent - 涨幅下限（%），默认 3
 * @param params.maxPercent - 涨幅上限（%），默认 10
 *
 * 需要至少 2 根 K 线（前一日 + 今日）。
 */
export const priceGainRangeRule: Rule = {
  id: 'price-gain-range',
  name: '涨幅区间',
  description: '日涨幅在指定区间内的标的',
  paramsSchema: [
    { key: 'minPercent', label: '涨幅下限 (%)', type: 'number', default: 3, min: -100, max: 100, step: 0.1 },
    { key: 'maxPercent', label: '涨幅上限 (%)', type: 'number', default: 10, min: -100, max: 100, step: 0.1 },
  ],
  evaluate(candles, params, _ctx) {
    if (candles.length < 2) return null

    const minPercent = (params.minPercent as number) ?? 3
    const maxPercent = (params.maxPercent as number) ?? 10
    const prevClose = candles[candles.length - 2].close
    const todayClose = candles[candles.length - 1].close

    if (prevClose <= 0) return null

    const gain = ((todayClose - prevClose) / prevClose) * 100
    if (gain < minPercent || gain > maxPercent) return null

    return {
      factorId: 'price-gain-range',
      value: 1,
      confidence: Math.min(1, (gain - minPercent) / (maxPercent - minPercent) + 0.3),
      evidence: `涨幅=${gain.toFixed(2)}%（区间 ${minPercent}%~${maxPercent}%）`,
      params: { minPercent, maxPercent, gain: Math.round(gain * 100) / 100 },
      timestamp: Date.now(),
    }
  },
}
