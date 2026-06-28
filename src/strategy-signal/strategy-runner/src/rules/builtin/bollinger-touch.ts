import type { Rule } from '../types'

/**
 * 布林带触及规则——当收盘价触及或突破上轨时触发看空（SHORT），
 * 触及或突破下轨时触发看多（LONG）。
 */
export const bollingerTouchRule: Rule = {
  id: 'bollinger-touch',
  name: '布林带触及',
  description: '收盘价触及布林带上轨（看空）或下轨（看多）时触发信号',
  paramsSchema: [
    { key: 'period', label: '布林带周期', type: 'number', default: 20, min: 5, max: 200 },
    { key: 'stddev', label: '标准差倍数', type: 'number', default: 2, min: 0.5, max: 5, step: 0.5 },
  ],
  evaluate(candles, params, ctx) {
    const period = (params.period as number) ?? 20
    const stddev = (params.stddev as number) ?? 2

    const upperResult = ctx.compute('bollinger', candles, { period, stddev })
    const smaResult = ctx.compute('sma', candles, { period })

    if (isNaN(upperResult.latest) || isNaN(smaResult.latest)) return null

    const close = candles[candles.length - 1].close
    const upper = upperResult.latest
    const middle = smaResult.latest
    const lower = middle - (upper - middle)  // 对称布林带

    if (close >= upper * 0.995) {
      return {
        factorId: 'bollinger-touch',
        value: -0.6,
        confidence: 0.6,
        evidence: `价格触及布林上轨 ${close.toFixed(2)} ≥ ${upper.toFixed(2)}`,
        params: { period, stddev },
        timestamp: Date.now(),
      }
    }
    if (close <= lower * 1.005) {
      return {
        factorId: 'bollinger-touch',
        value: 0.6,
        confidence: 0.6,
        evidence: `价格触及布林下轨 ${close.toFixed(2)} ≤ ${lower.toFixed(2)}`,
        params: { period, stddev },
        timestamp: Date.now(),
      }
    }
    return null
  },
}
