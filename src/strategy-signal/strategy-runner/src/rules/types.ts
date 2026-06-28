import type { Candle, ParamDef } from '@hon/edgeloop-types'
import type { IndicatorResult, FactorValue } from '../core/types'

/**
 * Rule 计算上下文——提供指标计算和规则调用能力。
 *
 * 支持两层调用：
 * - `compute()` → 基础因子（Indicator），返回数值序列
 * - `evaluateRule()` → 复合因子（Rule），返回判断结论
 *
 * `evaluateRule()` 内部通过 `getRule()` 查找并执行目标规则，
 * 递归深度由 `createRuleContext(depth, maxDepth)` 控制（默认最大 5 层）。
 */
export interface RuleContext {
  /** 当前评估的标的标识（如 PYTDX:600519）。用于板块检测、涨停计算等需要标的上下文的规则 */
  symbol?: string
  /** 调用基础因子（Indicator），返回原始数值序列 */
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult
  /**
   * 调用已注册的合成因子（Rule），返回 L3 因子值。
   *
   * @param ruleId - 目标规则 ID
   * @param candles - K 线序列（时间升序）
   * @param params - 传递给目标规则的参数
   * @returns 因子值（目标规则无匹配时返回 null，超过递归深度上限也返回 null）
   */
  evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): FactorValue | null
}

/**
 * 规则接口——接收 K 线数据和参数，结合指标计算和规则调用，输出判断结果。
 */
export interface Rule {
  id: string
  name: string
  description: string
  /** 规则类型，'template' 表示规则模版（可组合其他规则），缺省为 basic */
  type?: 'template'
  /** 规则可调参数定义（前端渲染参数控件用） */
  paramsSchema?: ParamDef[]
  evaluate(candles: Candle[], params: Record<string, unknown>, ctx: RuleContext): FactorValue | null
}
