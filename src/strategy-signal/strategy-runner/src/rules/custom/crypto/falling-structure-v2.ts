import type { Rule } from '../../types'
import type { FactorValue } from '../../../core/types'
import type { Candle } from '@hon/edgeloop-types'

/**
 * 下降结构 V2 规则——通过 market-structure-v2（CHoCH 锚定）筛选当前 LH/LL 主导的下降结构。
 *
 * 与 v1 的关键差异：v2 通过最后一个 CHoCH 锚定当前趋势起点，
 * 仅分析当前趋势的结构，避免多段趋势混合导致的信号稀释。
 *
 * @param candles - K 线序列（时间升序）
 * @param params - 规则参数（使用默认值）
 * @param ctx - 规则计算上下文
 * @returns 下降结构信号，非下降结构或数据不足时返回 null
 */
export const fallingStructureV2Rule: Rule = {
  id: 'falling-structure-v2',
  name: '下降结构 V2',
  description: '通过 CHoCH 锚定 + EMA20 验证识别当前 LH/LL 主导的下降结构',
  type: 'template',

  evaluate(candles: Candle[], _params: Record<string, unknown>, ctx): FactorValue | null {
    const msResult = ctx.evaluateRule('market-structure-v2', candles, {
      swingMode: 'percent',
      swingThreshold: 5,
      minSwingSpan: 3,
      minPoints: 3,
      emaPeriod: 0,
    })
    if (!msResult || msResult.value >= 0) return null

    return {
      factorId: 'falling-structure-v2',
      value: -0.7,
      confidence: msResult.confidence,
      evidence: `下降结构 V2：LH/LL 主导（${msResult.evidence}）`,
      params: {},
      timestamp: Date.now(),
    }
  },
}
