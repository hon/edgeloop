import type { Rule, RuleContext } from '@hon/edgeloop/strategy-runner/dist/lib'

/**
 * 超卖反弹规则模版——同时满足 RSI 超卖和 MACD 金叉时触发买入信号。
 *
 * 组合两个内置复合因子，仅当两者同时返回匹配时才输出信号：
 * - `rsi-oversold`：RSI 低于阈值
 * - `macd-golden-cross`：MACD 柱由负转正
 *
 * @param params.rsiThreshold - RSI 超卖阈值，默认 30
 * @param params.minMagnitude - MACD 金叉最小振幅，默认 0.001
 */
export const oversoldBounceRule: Rule = {
  id: 'oversold-bounce',
  name: '超卖反弹',
  description: 'RSI 超卖 + MACD 金叉组合信号',
  type: 'template',
  evaluate(candles, params, ctx) {
    const rsiThreshold = (params.rsiThreshold as number) ?? 30
    const minMagnitude = (params.minMagnitude as number) ?? 0.001

    // 1. 调用 rsi-oversold 复合因子
    const rsiJudgement = ctx.evaluateRule('rsi-oversold', candles, { threshold: rsiThreshold })
    if (!rsiJudgement) return null

    // 2. 调用 macd-golden-cross 复合因子
    const macdJudgement = ctx.evaluateRule('macd-golden-cross', candles, { minMagnitude })
    if (!macdJudgement) return null

    // 3. 两者都满足
    return {
      factorId: 'oversold-bounce',
      value: (rsiJudgement.value + macdJudgement.value) / 2,
      confidence: (rsiJudgement.confidence + macdJudgement.confidence) / 2,
      evidence: `${rsiJudgement.evidence} + ${macdJudgement.evidence}`,
      params: { rsiThreshold, minMagnitude },
      timestamp: Date.now(),
    }
  },
}
