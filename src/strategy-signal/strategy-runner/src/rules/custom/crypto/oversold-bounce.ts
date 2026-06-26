import type { Rule } from '../../types'
import type { FactorValue } from '../../../core/types'
import type { Candle } from '@hon/edgeloop-types'

/**
 * 超卖反弹规则模版——RSI 超卖 + MACD 金叉组合信号。
 *
 * @param candles - K 线序列（时间升序）
 * @param params.rsiThreshold - RSI 超卖阈值，默认 30
 * @param params.minMagnitude - MACD 金叉最小振幅，默认 0.001
 * @param ctx - 规则计算上下文
 * @returns 双因子同时满足时返回信号，否则返回 null
 */
export const oversoldBounceRule: Rule = {
  id: 'oversold-bounce',
  name: '超卖反弹',
  description: 'RSI 超卖 + MACD 金叉组合信号',
  type: 'template',

  evaluate(candles: Candle[], params: Record<string, unknown>, ctx): FactorValue | null {
    const rsiThreshold = (params.rsiThreshold as number) ?? 30
    const minMagnitude = (params.minMagnitude as number) ?? 0.001

    const rsiJudgement = ctx.evaluateRule('rsi-oversold', candles, { threshold: rsiThreshold })
    if (!rsiJudgement) return null

    const macdJudgement = ctx.evaluateRule('macd-golden-cross', candles, { minMagnitude })
    if (!macdJudgement) return null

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
