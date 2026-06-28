import type { Rule } from '../types'

/**
 * MACD 金叉规则——在完整 K 线窗口内查找最近一次 MACD 柱由负转正（LONG）。
 *
 * 从最新柱线向前扫描，返回最近一次金叉信号。跳过 EMA 初始化期（前 slow 根柱线）
 * 并过滤振幅过小的伪交叉（默认 |curr| > 0.001）。
 *
 * @param params.minMagnitude - 最小柱线振幅阈值，默认 0.001
 */
export const macdGoldenCrossRule: Rule = {
  id: 'macd-golden-cross',
  name: 'MACD 金叉',
  description: 'MACD 柱由负转正时触发金叉信号',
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

    // slow + signal 是最小数据量门禁；skip 前 slow 根避免 EMA 种子导致 histogram[0]=0 的伪影
    if (result.values.length < slow + signal || isNaN(result.latest)) return null

    for (let i = result.values.length - 1; i > slow; i--) {
      const prev = result.values[i - 1]
      const curr = result.values[i]
      if (curr <= minMagnitude) continue
      if (prev <= 0 && curr > 0) {
        return {
          factorId: 'macd-golden-cross',
          value: 0.7,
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
