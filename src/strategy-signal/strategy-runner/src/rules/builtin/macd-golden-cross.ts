import type { Rule } from '../types'

/**
 * MACD 金叉规则——在完整 K 线窗口内查找最近一次 MACD 柱由负转正（LONG）。
 *
 * 从最新柱线向前扫描，返回最近一次金叉信号。若窗口内无交叉则返回 null。
 */
export const macdGoldenCrossRule: Rule = {
  id: 'macd-golden-cross',
  name: 'MACD 金叉',
  description: 'MACD 柱由负转正时触发金叉信号',
  evaluate(candles, params, ctx) {
    const fast = (params.fast as number) ?? 12
    const slow = (params.slow as number) ?? 26
    const signal = (params.signal as number) ?? 9
    const result = ctx.compute('macd', candles, { fast, slow, signal })

    if (result.values.length < 2 || isNaN(result.latest)) return null

    // 从最新柱线向前扫描，查找最近一次金叉（prev ≤ 0 → curr > 0）
    for (let i = result.values.length - 1; i >= 1; i--) {
      const prev = result.values[i - 1]
      const curr = result.values[i]
      if (prev <= 0 && curr > 0) {
        return {
          ruleId: 'macd-golden-cross',
          verdict: 'LONG',
          confidence: 0.7,
          evidence: `MACD 金叉（${prev.toFixed(2)} → ${curr.toFixed(2)}）`,
          params: { fast, slow, signal },
          timestamp: Date.now(),
        }
      }
    }
    return null
  },
}
