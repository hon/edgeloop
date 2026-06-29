import type { Rule } from '../../types'

/**
 * 价格区间规则——检测收盘价是否在指定价格区间内。
 *
 * @param params.minPrice - 最低价（元），默认 0
 * @param params.maxPrice - 最高价（元），默认 100
 * @returns 收盘价在区间内返回 FactorValue，否则返回 null
 *
 * 需要至少 1 根 K 线。
 */
export const priceRangeRule: Rule = {
  id: 'price-range',
  name: '价格区间',
  description: '收盘价在指定价格区间内的标的',
  paramsSchema: [
    { key: 'minPrice', label: '最低价 (元)', type: 'number', default: 0, min: 0, max: 10000, step: 0.01 },
    { key: 'maxPrice', label: '最高价 (元)', type: 'number', default: 100, min: 0, max: 10000, step: 0.01 },
  ],
  evaluate(candles, params, _ctx) {
    if (candles.length < 1) return null

    const minPrice = (params.minPrice as number) ?? 0
    const maxPrice = (params.maxPrice as number) ?? 100
    const close = candles[candles.length - 1].close

    if (close < minPrice || close > maxPrice) return null

    const mid = (minPrice + maxPrice) / 2
    const halfRange = (maxPrice - minPrice) / 2
    const confidence = halfRange > 0 ? 1 - Math.abs(close - mid) / halfRange : 1

    return {
      factorId: 'price-range',
      value: 1,
      confidence: Math.max(0, Math.min(1, confidence)),
      evidence: `价格=${close.toFixed(2)}元（区间 ${minPrice}~${maxPrice}元）`,
      params: { minPrice, maxPrice, close: Math.round(close * 100) / 100 },
      timestamp: Date.now(),
    }
  },
}
