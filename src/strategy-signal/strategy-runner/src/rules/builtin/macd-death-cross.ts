import type { Rule } from '../types'

/**
 * MACD 死叉规则——在完整 K 线窗口内查找最近一次 MACD 柱由正转负（SHORT）。
 *
 * 从最新柱线向前扫描，返回最近一次死叉信号。跳过 EMA 初始化期（前 slow 根柱线）
 * 并过滤振幅过小的伪交叉（默认 |curr| > 0.001）。
 *
 * @param params.minMagnitude - 最小柱线振幅阈值，默认 0.001
 */
export const macdDeathCrossRule: Rule = {
  id: 'macd-death-cross',
  name: 'MACD 死叉',
  description: 'MACD 柱由正转负时触发死叉信号',
  paramsSchema: [
    { key: 'fast', label: '快线周期', type: 'number', default: 12, min: 2, max: 100 },
    { key: 'slow', label: '慢线周期', type: 'number', default: 26, min: 2, max: 200 },
    { key: 'signal', label: '信号线周期', type: 'number', default: 9, min: 2, max: 100 },
  ],
  evaluate(candles, params, ctx) {
    const fast = (params.fast as number) ?? 12
    const slow = (params.slow as number) ?? 26
    const signal = (params.signal as number) ?? 9
    const minMagnitude = (params.minMagnitude as number) ?? 0.001
    const result = ctx.compute('macd', candles, { fast, slow, signal })

    if (result.values.length < slow + signal || isNaN(result.latest)) return null

    for (let i = result.values.length - 1; i > slow; i--) {
      const prev = result.values[i - 1]
      const curr = result.values[i]
      if (Math.abs(curr) <= minMagnitude) continue
      if (prev >= 0 && curr < 0) {
        return {
          factorId: 'macd-death-cross',
          value: -0.7,
          confidence: 0.7,
          evidence: `MACD 死叉（${prev.toFixed(2)} → ${curr.toFixed(2)}）`,
          params: { fast, slow, signal },
          timestamp: Date.now(),
        }
      }
    }
    return null
  },
}
