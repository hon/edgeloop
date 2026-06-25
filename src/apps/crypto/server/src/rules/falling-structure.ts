import type { Rule, RuleContext, FactorValue } from '@hon/edgeloop/strategy-runner/dist/lib'

/**
 * 下降结构规则模版——通过调用内置 market-structure 规则筛选 LH（更低高点）/ LL（更低低点）主导的下降结构。
 *
 * 调用内置 market-structure 规则（使用默认参数），仅在其结果判定为下降趋势（value < 0）时输出信号，
 * 否则返回 null。默认参数：period=14, baseAtrMult=1.5, minPoints=4。
 *
 * 与上升结构（rising-structure）规则对称，适合在前端规则菜单中作为独立的"下降结构"选项。
 *
 * @param candles - K 线序列（时间升序）
 * @param params - 规则参数（本规则不使用自定义参数，全部走默认值）
 * @param ctx - 规则计算上下文，提供 evaluateRule 调用能力
 * @returns 下降结构信号（value < 0 表示 LH/LL 主导），非下降结构或数据不足时返回 null
 *
 * @example
 * ```ts
 * const result = fallingStructureRule.evaluate(candles, {}, ctx)
 * // result.value < 0 → LH/LL 主导的下降结构
 * // result === null → 非下降结构或数据不足
 * ```
 */
export const fallingStructureRule: Rule = {
  id: 'falling-structure',
  name: '下降结构',
  description: '通过检测 LH（更低高点）/ LL（更低低点）识别下降结构',
  type: 'template',

  evaluate(candles, params, ctx): FactorValue | null {
    // 调用内置 market-structure 规则（使用默认参数）
    const msResult = ctx.evaluateRule('market-structure', candles, {})
    if (!msResult) return null

    // 仅当 market-structure 判定为下降趋势（value < 0）时输出信号
    if (msResult.value >= 0) return null

    return {
      factorId: 'falling-structure',
      value: msResult.value,
      confidence: msResult.confidence,
      evidence: `下降结构：LH/LL 主导（${msResult.evidence}）`,
      params: { },
      timestamp: Date.now(),
    }
  },
}
