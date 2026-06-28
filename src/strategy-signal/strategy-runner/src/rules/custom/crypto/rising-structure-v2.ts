import type { Rule } from '../../types'
import type { FactorValue } from '../../../core/types'
import type { Candle } from '@hon/edgeloop-types'

/**
 * 上升结构 V2 规则——通过 market-structure-v2（CHoCH 锚定）筛选当前 HH/HL 主导的上升结构。
 *
 * 与 v1 的关键差异：v2 通过最后一个 CHoCH 锚定当前趋势起点，
 * 仅分析当前趋势的结构，避免多段趋势混合导致的信号稀释。
 *
 * @param candles - K 线序列（时间升序）
 * @param params - 规则参数（使用默认值）
 * @param ctx - 规则计算上下文
 * @returns 上升结构信号，非上升结构或数据不足时返回 null
 */
export const risingStructureV2Rule: Rule = {
  id: 'rising-structure-v2',
  name: '上升结构 V2',
  description: '通过 CHoCH 锚定识别当前 HH/HL 上升结构。参数可调：swingThreshold(默认5), minSwingSpan(3), minPoints(3)',
  type: 'template',
  paramsSchema: [
    { key: 'swingMode', label: '摆动阈值模式', type: 'select', default: 'percent', options: [{ value: 'percent', label: '百分比' }, { value: 'atr', label: 'ATR 倍数' }] },
    { key: 'swingThreshold', label: '摆动阈值', type: 'number', default: 5, min: 1, max: 20, step: 0.5 },
    { key: 'minSwingSpan', label: '最小摆动间隔', type: 'number', default: 3, min: 1, max: 20 },
    { key: 'emaPeriod', label: 'EMA 验证周期', type: 'number', default: 0, min: 0, max: 200 },
  ],

  evaluate(candles: Candle[], params: Record<string, unknown>, ctx): FactorValue | null {
    const mergedParams = {
      swingMode: (params.swingMode as string) ?? 'percent',
      swingThreshold: (params.swingThreshold as number) ?? 5,
      minSwingSpan: (params.minSwingSpan as number) ?? 3,
      minPoints: (params.minPoints as number) ?? 3,
      emaPeriod: (params.emaPeriod as number) ?? 0,
      ...params,
    }
    const msResult = ctx.evaluateRule('market-structure-v2', candles, mergedParams)
    if (!msResult || msResult.value <= 0) return null

    return {
      factorId: 'rising-structure-v2',
      value: msResult.value,
      confidence: msResult.confidence,
      evidence: `上升结构 V2：HH/HL 主导（${msResult.evidence}）`,
      params: {},
      timestamp: Date.now(),
    }
  },
}
