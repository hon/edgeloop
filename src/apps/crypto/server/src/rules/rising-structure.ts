import type { Rule, RuleContext, FactorValue } from '@hon/edgeloop/strategy-runner/dist/lib'

/**
 * 上升结构规则模版——通过调用内置 market-structure 规则筛选 HH（更高高点）/ HL（更高低点）主导的上升结构。
 *
 * 调用内置 market-structure 规则（使用默认参数），仅在其结果判定为上升趋势（value > 0）时输出信号，
 * 否则返回 null。默认参数：period=14, baseAtrMult=1.5, minPoints=4。
 *
 * 不同于 market-structure 的"上升/下降/震荡"三态判断，本规则只关注上升方向，
 * 适合在前端规则菜单中作为独立的"上升结构"选项。
 *
 * @param candles - K 线序列（时间升序）
 * @param params - 规则参数（本规则不使用自定义参数，全部走默认值）
 * @param ctx - 规则计算上下文，提供 evaluateRule 调用能力
 * @returns 上升结构信号（value > 0 表示 HH/HL 主导），非上升结构或数据不足时返回 null
 *
 * @example
 * ```ts
 * const result = risingStructureRule.evaluate(candles, {}, ctx)
 * // result.value > 0 → HH/HL 主导的上升结构
 * // result === null → 非上升结构或数据不足
 * ```
 */
export const risingStructureRule: Rule = {
  id: 'rising-structure',
  name: '上升结构',
  description: '通过检测 HH（更高高点）/ HL（更高低点）识别上升结构',
  type: 'template',

  evaluate(candles, params, ctx): FactorValue | null {
    // 调用内置 market-structure 规则（使用默认参数）
    const msResult = ctx.evaluateRule('market-structure', candles, {})
    if (!msResult) return null

    // 仅当 market-structure 判定为上升趋势（value > 0）时输出信号
    if (msResult.value <= 0) return null

    return {
      factorId: 'rising-structure',
      value: msResult.value,
      confidence: msResult.confidence,
      evidence: `上升结构：HH/HL 主导（${msResult.evidence}）`,
      params: { },
      timestamp: Date.now(),
    }
  },
}
