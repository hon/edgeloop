import type { Rule } from '../types'

/**
 * MACD 金叉/死叉规则——当 MACD 柱由负转正时触发金叉（LONG），
 * 由正转负时触发死叉（SHORT）。
 */
export const macdCrossRule: Rule = {
  id: 'macd-cross',
  name: 'MACD 金叉/死叉',
  description: 'MACD 柱由负转正（金叉）或正转负（死叉）时触发信号',
  evaluate(candles, params, ctx) {
    const fast = (params.fast as number) ?? 12
    const slow = (params.slow as number) ?? 26
    const signal = (params.signal as number) ?? 9
    const result = ctx.compute('macd', candles, { fast, slow, signal })

    if (result.values.length < 2 || isNaN(result.latest)) return null

    const prev = result.values[result.values.length - 2]
    const curr = result.values[result.values.length - 1]

    if (prev <= 0 && curr > 0) {
      return {
        ruleId: 'macd-cross',
        verdict: 'LONG',
        confidence: 0.7,
        evidence: `MACD 金叉（${prev.toFixed(2)} → ${curr.toFixed(2)}）`,
        params: { fast, slow, signal },
        timestamp: Date.now(),
      }
    }
    if (prev >= 0 && curr < 0) {
      return {
        ruleId: 'macd-cross',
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
