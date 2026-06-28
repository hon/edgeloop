import type { Rule } from '../../types'
import type { FactorValue } from '../../../core/types'
import type { Candle } from '@hon/edgeloop-types'

/**
 * 下降结构规则——通过 market-structure（含 EMA20 验证）筛选 LH/LL 主导的下降结构。
 *
 * @param candles - K 线序列（时间升序）
 * @param params - 规则参数（使用默认值）
 * @param ctx - 规则计算上下文
 * @returns 下降结构信号，非下降结构或数据不足时返回 null
 */
export const fallingStructureRule: Rule = {
  id: 'falling-structure',
  name: '下降结构',
  description: '通过检测 LH（更低高点）/ LL（更低低点）+ EMA20 验证识别下降结构',
  type: 'template',
  paramsSchema: [
    { key: 'period', label: 'ATR 周期', type: 'number', default: 14, min: 2, max: 100 },
    { key: 'swingMode', label: '摆动阈值模式', type: 'select', default: 'atr', options: [{ value: 'atr', label: 'ATR 倍数' }, { value: 'percent', label: '百分比' }] },
    { key: 'swingThreshold', label: '摆动阈值', type: 'number', default: 1.5, min: 0.5, max: 20, step: 0.5 },
    { key: 'minSwingSpan', label: '最小摆动间隔', type: 'number', default: 3, min: 1, max: 20 },
    { key: 'minPoints', label: '最少结构点数', type: 'number', default: 4, min: 2, max: 20 },
    { key: 'emaPeriod', label: 'EMA 验证周期', type: 'number', default: 0, min: 0, max: 200 },
  ],

  evaluate(candles: Candle[], _params: Record<string, unknown>, ctx): FactorValue | null {
    const msResult = ctx.evaluateRule('market-structure', candles, {
      swingMode: 'percent',
      swingThreshold: 5,
      minSwingSpan: 3,
      minPoints: 5,
      emaPeriod: 20,
    })
    if (!msResult || msResult.value >= 0) return null

    return {
      factorId: 'falling-structure',
      value: msResult.value,
      confidence: msResult.confidence,
      evidence: `下降结构：LH/LL 主导（${msResult.evidence}）`,
      params: {},
      timestamp: Date.now(),
    }
  },
}
