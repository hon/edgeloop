import type { Candle } from '@hon/edgeloop-types'
import type { IndicatorResult, RuleJudgement } from '../core/types'

/**
 * Rule 计算上下文——提供指标计算能力，供 Rule 在 evaluate 时使用。
 */
export interface RuleContext {
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult
}

/**
 * 规则接口——接收 K 线数据和参数，结合指标计算，输出判断结果。
 */
export interface Rule {
  id: string
  name: string
  description: string
  /** 规则类型，'template' 表示规则模版，缺省为 basic */
  type?: 'template'
  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): RuleJudgement | null
}
