import type { Candle } from '@hon/edgeloop-types'
import type { Rule, RuleContext } from '../types'
import { computeZigzagAtr, zigzag, type Swing } from './zigzag-utils'
import { findCHoCHs, findLastCHoCH } from './choch'
import { buildStructure, detectState, confirmWithEma, type MarketState } from './market-structure'

// ══════════════════════════════════════════════
//  Rule 定义
// ══════════════════════════════════════════════

/**
 * 市场结构 V2 规则——以最后一个 CHoCH 为锚点，仅分析当前趋势的市场结构。
 *
 * **与 v1 的核心差异**：
 * v1 对全量结构点混合计数，多段趋势切换时新旧趋势结构点互相抵消。
 * v2 先通过 CHoCH 锚定当前趋势起点，仅分析起点之后的结构点，
 * 从而输出更干净的上升/下降/震荡判断。
 *
 * **内部流程**：
 * 1. Zigzag 摆动点检测
 * 2. CHoCH 检测 → 找到最后一个趋势反转点
 * 3. 若找到 CHoCH：以 CHoCH 前的反向极点作为当前趋势起点，切片 swing
 * 4. 若未找到 CHoCH：退化为全量 swing 分析
 * 5. 结构标注 → 趋势判定 → EMA 验证 → 输出
 *
 * @param params.period - ATR 计算周期，默认 14
 * @param params.swingMode - 摆动阈值模式：'atr' | 'percent'，默认 'atr'
 * @param params.swingThreshold - 摆动阈值：atr 模式默认 1.5，percent 模式默认 5
 * @param params.minSwingSpan - 相邻摆动点最少 K 线间隔，默认 3
 * @param params.minPoints - 最少结构点数要求，默认 4
 * @param params.emaPeriod - EMA 趋势验证周期，默认 0（禁用）
 *
 * @example
 * ```ts
 * const result = marketStructureV2Rule.evaluate(candles, {}, ctx)
 * // result?.factorId → 'market-structure-v2'
 * // result?.evidence → '上升趋势（CHoCH锚定，看多:3, 看空:0，最近6个结构点）'
 * ```
 */
export const marketStructureV2Rule: Rule = {
  id: 'market-structure-v2',
  name: '市场结构 V2',
  description: '通过 CHoCH 锚定当前趋势起点，检测上升/下降/震荡市场结构',
  evaluate(candles, params, ctx) {
    const period = (params.period as number) ?? 14
    const swingMode = ((params.swingMode as string) ?? 'atr') as 'atr' | 'percent'
    const swingThreshold = (params.swingThreshold as number)
      ?? (params.baseAtrMult as number)
      ?? (swingMode === 'percent' ? 5 : 1.5)
    const minSwingSpan = (params.minSwingSpan as number) ?? 3
    const minPoints = (params.minPoints as number) ?? 4
    const emaPeriod = (params.emaPeriod as number) ?? 0

    // 参数合法性门禁
    if (!Number.isFinite(period) || period < 1) return null
    if (!Number.isFinite(swingThreshold) || swingThreshold <= 0) return null
    if (!Number.isFinite(minSwingSpan) || minSwingSpan < 1) return null
    if (!Number.isFinite(minPoints) || minPoints < 1) return null

    // 数据量门禁：ATR 初始化 + 结构点建立
    if (candles.length < period + minPoints) return null

    const atrMap = computeZigzagAtr(candles, period)
    const swings = zigzag(candles, atrMap, swingMode, swingThreshold, minSwingSpan)

    // ── CHoCH 锚定：找到最后一个趋势反转点 ──
    const chocEvents = findCHoCHs(swings)
    let chocAnchored = false

    // 从最后一个 CHoCH 往前找，直到找到一个切片后 swing 足够的
    let currentSwings: Swing[] | null = null
    for (let i = chocEvents.length - 1; i >= 0; i--) {
      const event = chocEvents[i]
      const triggerIndex = event.triggerSwingIndex
      if (triggerIndex >= 0 && swings.length - triggerIndex >= 3) {
        currentSwings = swings.slice(triggerIndex)
        chocAnchored = true
        break
      }
    }

    if (currentSwings !== null) {
      const structure = buildStructure(currentSwings)
      const state = detectState(structure, minPoints)
      const verifiedState = confirmWithEma(state, candles, emaPeriod, ctx)

      const { bullish, bearish } = countStructure(structure)
      return buildJudgement(verifiedState, state, bullish, bearish, structure, emaPeriod, {
        period, swingMode, swingThreshold, minSwingSpan, minPoints,
        chocAnchored: true,
      })
    }

    // ── 未找到 CHoCH → 退化全量分析 ──
    const structure = buildStructure(swings)
    const state = detectState(structure, minPoints)
    const verifiedState = confirmWithEma(state, candles, emaPeriod, ctx)

    const { bullish, bearish } = countStructure(structure)
    return buildJudgement(verifiedState, state, bullish, bearish, structure, emaPeriod, {
      period, swingMode, swingThreshold, minSwingSpan, minPoints,
      chocAnchored: false,
    })
  },
}

// ── 内部 Helper ──

/**
 * 统计结构点中的看多/看空数量。
 */
function countStructure(structure: ReturnType<typeof buildStructure>) {
  const recent = structure.slice(-Math.min(10, structure.length))
  let bullish = 0
  let bearish = 0
  for (const p of recent) {
    if (p.type === 'HH' || p.type === 'HL') bullish++
    if (p.type === 'LH' || p.type === 'LL') bearish++
  }
  return { bullish, bearish }
}

/**
 * 构造 RuleJudgement 返回值。
 */
function buildJudgement(
  verifiedState: MarketState,
  rawState: MarketState,
  bullish: number,
  bearish: number,
  structure: ReturnType<typeof buildStructure>,
  emaPeriod: number,
  meta: { period: number; swingMode: string; swingThreshold: number; minSwingSpan: number; minPoints: number; chocAnchored: boolean },
) {
  const total = bullish + bearish
  const confidence = total > 0 ? Math.abs(bullish - bearish) / total : 0

  const stateLabel: Record<MarketState, string> = {
    uptrend: '上升趋势',
    downtrend: '下降趋势',
    range: '震荡区间',
  }

  const valueMap: Record<MarketState, number> = {
    uptrend: confidence,
    downtrend: -confidence,
    range: 0,
  }

  const emaInfo = emaPeriod > 0
    ? `，EMA${emaPeriod}验证${verifiedState === rawState ? '通过' : '降级为震荡'}`
    : ''

  const anchorLabel = meta.chocAnchored ? 'CHoCH锚定' : '全量分析'

  return {
    factorId: 'market-structure-v2',
    value: valueMap[verifiedState],
    confidence: verifiedState === 'range' && rawState !== 'range' ? 0 : confidence,
    evidence: `${stateLabel[verifiedState]}（${anchorLabel}，看多:${bullish}, 看空:${bearish}，最近${Math.min(10, structure.length)}个结构点${emaInfo}）`,
    params: {
      period: meta.period,
      swingMode: meta.swingMode,
      swingThreshold: meta.swingThreshold,
      minSwingSpan: meta.minSwingSpan,
      minPoints: meta.minPoints,
      ...(emaPeriod > 0 ? { emaPeriod } : {}),
    },
    timestamp: Date.now(),
  }
}
