import type { Rule } from '../../types'
import type { FactorValue } from '../../../core/types'
import type { Candle } from '@hon/edgeloop-types'

/**
 * 下降结构规则——通过 market-structure + EMA20 均线验证筛选真下降趋势。
 *
 * 双重验证：
 * 1. market-structure 判为下降趋势（value < 0，LH/LL 主导）
 * 2. 价格在 EMA20 下方运行（排除上涨中的回调假信号）
 *
 * @param candles - K 线序列（时间升序）
 * @param params - 规则参数（使用默认值）
 * @param ctx - 规则计算上下文
 * @returns 下降结构信号，非下降结构或均线不配合时返回 null
 */
export const fallingStructureRule: Rule = {
  id: 'falling-structure',
  name: '下降结构',
  description: '通过检测 LH（更低高点）/ LL（更低低点）+ EMA20 均线验证识别下降结构',
  type: 'template',

  evaluate(candles: Candle[], _params: Record<string, unknown>, ctx): FactorValue | null {
    // 1. market-structure 判下降趋势（收紧参数减少噪声）
    const msResult = ctx.evaluateRule('market-structure', candles, {
      baseAtrMult: 2.0,
      minPoints: 5,
    })
    if (!msResult || msResult.value >= 0) return null

    // 2. 价格必须在 EMA20 下方运行
    const ema20 = ctx.compute('ema', candles, { period: 20 })
    if (!ema20 || ema20.values.length === 0) return null
    const lastClose = candles[candles.length - 1].close
    const lastEma = ema20.values[ema20.values.length - 1]
    if (lastClose > lastEma) return null

    return {
      factorId: 'falling-structure',
      value: msResult.value,
      confidence: msResult.confidence,
      evidence: `下降结构：LH/LL 主导，价格在 EMA20 下方（${msResult.evidence}）`,
      params: {},
      timestamp: Date.now(),
    }
  },
}
