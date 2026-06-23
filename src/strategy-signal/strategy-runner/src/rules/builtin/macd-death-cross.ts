import type { Rule } from '../types'

/**
 * MACD 死叉规则——当 MACD 柱由正转负时触发做空信号（SHORT）。
 */
export const macdDeathCrossRule: Rule = {
  id: 'macd-death-cross',
  name: 'MACD 死叉',
  description: 'MACD 柱由正转负时触发死叉信号',
  evaluate(candles, params, ctx) {
    const fast = (params.fast as number) ?? 12
    const slow = (params.slow as number) ?? 26
    const signal = (params.signal as number) ?? 9
    const result = ctx.compute('macd', candles, { fast, slow, signal })

    if (result.values.length < 2 || isNaN(result.latest)) return null

    const prev = result.values[result.values.length - 2]
    const curr = result.values[result.values.length - 1]

    if (prev >= 0 && curr < 0) {
      return {
        ruleId: 'macd-death-cross',
        verdict: 'SHORT',
        confidence: 0.7,
        evidence: `MACD 死叉（${prev.toFixed(2)} → ${curr.toFixed(2)}）`,
        params: { fast, slow, signal },
        timestamp: Date.now(),
      }
    }
    return null
  },
}
