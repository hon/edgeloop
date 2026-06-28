import type { Rule } from '../types'

/**
 * RSI 超卖规则——当 RSI 低于阈值时触发超卖买入信号（LONG）。
 *
 * @param params.period - RSI 计算周期，默认 14
 * @param params.threshold - 超卖阈值，默认 30
 */
export const rsiOversoldRule: Rule = {
  id: 'rsi-oversold',
  name: 'RSI 超卖',
  description: 'RSI 低于阈值时触发超卖信号',
  paramsSchema: [
    { key: 'period', label: 'RSI 周期', type: 'number', default: 14, min: 2, max: 100 },
    { key: 'threshold', label: '超卖阈值', type: 'number', default: 30, min: 1, max: 100 },
  ],
  evaluate(candles, params, ctx) {
    const threshold = (params.threshold as number) ?? 30
    const period = (params.period as number) ?? 14
    const result = ctx.compute('rsi', candles, { period })
    if (isNaN(result.latest)) return null
    if (result.latest < threshold) {
      return {
        factorId: 'rsi-oversold',
        value: Math.min(1, (threshold - result.latest) / threshold),
        confidence: Math.min(1, (threshold - result.latest) / threshold + 0.5),
        evidence: `RSI=${result.latest.toFixed(1)}，低于阈值 ${threshold}`,
        params: { period, threshold },
        timestamp: Date.now(),
      }
    }
    return null
  },
}
