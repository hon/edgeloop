import type { Rule } from '../../types'
import type { FactorValue } from '../../../core/types'
import type { Candle } from '@hon/edgeloop-types'

/**
 * 上升结构规则——通过 market-structure（含 EMA20 验证）筛选 HH/HL 主导的上升结构。
 *
 * @param candles - K 线序列（时间升序）
 * @param params - 规则参数（使用默认值）
 * @param ctx - 规则计算上下文
 * @returns 上升结构信号，非上升结构或数据不足时返回 null
 */
export const risingStructureRule: Rule = {
  id: 'rising-structure',
  name: '上升结构',
  description: '通过检测 HH（更高高点）/ HL（更高低点）+ EMA20 验证识别上升结构',
  type: 'template',

  evaluate(candles: Candle[], _params: Record<string, unknown>, ctx): FactorValue | null {
    const msResult = ctx.evaluateRule('market-structure', candles, {
      swingMode: 'percent',
      swingThreshold: 5,
      minSwingSpan: 3,
      minPoints: 5,
      emaPeriod: 20,
    })
    if (!msResult || msResult.value <= 0) return null

    return {
      factorId: 'rising-structure',
      value: msResult.value,
      confidence: msResult.confidence,
      evidence: `上升结构：HH/HL 主导（${msResult.evidence}）`,
      params: {},
      timestamp: Date.now(),
    }
  },
}
