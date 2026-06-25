import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/dist/lib'

/**
 * 超卖反弹规则模版——当 RSI 超卖且 MACD 出现金叉时触发买入信号（LONG）。
 *
 * 组合 RSI 和 MACD 两个指标，仅当两者同时满足条件时才输出信号：
 * 1. RSI(14) 低于阈值（默认 30），处于超卖状态
 * 2. MACD(12,26,9) 柱线最近一次由负转正（金叉）
 *
 * @param params.rsiPeriod - RSI 计算周期，默认 14
 * @param params.rsiThreshold - RSI 超卖阈值，默认 30
 * @param params.minMagnitude - MACD 金叉最小振幅阈值，默认 0.001
 */
export const oversoldBounceRule: Rule = {
  id: 'oversold-bounce',
  name: '超卖反弹',
  description: 'RSI 超卖 + MACD 金叉组合信号',
  type: 'template',
  evaluate(candles, params, ctx) {
    const rsiPeriod = (params.rsiPeriod as number) ?? 14
    const rsiThreshold = (params.rsiThreshold as number) ?? 30
    const minMagnitude = (params.minMagnitude as number) ?? 0.001
    const fast = (params.fast as number) ?? 12
    const slow = (params.slow as number) ?? 26
    const signal = (params.signal as number) ?? 9

    // 1. RSI 判断
    const rsiResult = ctx.compute('rsi', candles, { period: rsiPeriod })
    if (isNaN(rsiResult.latest) || rsiResult.latest >= rsiThreshold) return null

    // 2. MACD 判断——查找最近一次金叉
    const macdResult = ctx.compute('macd', candles, { fast, slow, signal })
    if (macdResult.values.length < slow + signal || isNaN(macdResult.latest)) return null

    let goldenCrossFound = false
    let macdEvidence = ''
    for (let i = macdResult.values.length - 1; i > slow; i--) {
      const prev = macdResult.values[i - 1]
      const curr = macdResult.values[i]
      if (curr <= minMagnitude) continue
      if (prev <= 0 && curr > 0) {
        goldenCrossFound = true
        macdEvidence = `MACD 金叉（${prev.toFixed(2)} → ${curr.toFixed(2)}）`
        break
      }
    }

    if (!goldenCrossFound) return null

    // 3. 两者都满足
    return {
      ruleId: 'oversold-bounce',
      verdict: 'LONG',
      confidence: Math.min(1, (rsiThreshold - rsiResult.latest) / rsiThreshold + 0.5),
      evidence: `RSI=${rsiResult.latest.toFixed(1)} 超卖 + ${macdEvidence}`,
      params: { rsiPeriod, rsiThreshold, fast, slow, signal },
      timestamp: Date.now(),
    }
  },
}
