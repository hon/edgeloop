import type { Candle } from '@hon/edgeloop-types'
import type { Rule, RuleContext } from '../types'
import { computeZigzagAtr, type Swing } from './zigzag-utils'
import { zigzagV2 } from './zigzag-v2'
import { findCHoCHs, type CHoCHEvent } from './choch'
import { confirmWithEma } from './market-structure'
import type { MarketState } from './market-structure'

// ══════════════════════════════════════════════
//  Rule 定义
// ══════════════════════════════════════════════

/**
 * 市场结构 V2 规则——以最后一个 CHoCH 为锚点，用 HL/LH 防守系统判定当前趋势。
 *
 * **与 v1 的核心差异**：
 * v1 对所有结构点混合统计看多/看空比例，趋势内部的自然回调（LH/LL）会被计为看空。
 * v2 用「HL 防守」逻辑：上升趋势中，只要价格不跌破最近一个 HL 低点，趋势就持续。
 * 中间的回调（LH/LL）不改变趋势判定。
 *
 * @param params.swingMode - 摆动阈值模式，默认 'percent'
 * @param params.swingThreshold - 摆动阈值，默认 5
 * @param params.minSwingSpan - 相邻摆动最少 K 线间隔，默认 3
 * @param params.emaPeriod - EMA 验证周期，默认 0（禁用）
 */
export const marketStructureV2Rule: Rule = {
  id: 'market-structure-v2',
  name: '市场结构 V2',
  description: 'CHoCH 锚定 + HL/LH 防守系统判定当前趋势',
  evaluate(candles, params, ctx) {
    const period = (params.period as number) ?? 14
    const swingMode = ((params.swingMode as string) ?? 'percent') as 'atr' | 'percent'
    const swingThreshold = (params.swingThreshold as number)
      ?? (params.baseAtrMult as number)
      ?? (swingMode === 'percent' ? 5 : 1.5)
    const minSwingSpan = (params.minSwingSpan as number) ?? 3
    const emaPeriod = (params.emaPeriod as number) ?? 0

    if (!Number.isFinite(period) || period < 1) return null
    if (!Number.isFinite(swingThreshold) || swingThreshold <= 0) return null
    if (!Number.isFinite(minSwingSpan) || minSwingSpan < 1) return null

    if (candles.length < period + 4) return null

    const atrMap = computeZigzagAtr(candles, period)
    const swings = zigzagV2(candles, atrMap, swingMode, swingThreshold, minSwingSpan)

    // ── CHoCH 锚定：以最后 CHoCH 方向为准，同方向回溯 ──
    const chocEvents = findCHoCHs(swings)

    if (chocEvents.length > 0) {
      const lastDirection = chocEvents[chocEvents.length - 1].type
      for (let i = chocEvents.length - 1; i >= 0; i--) {
        const event = chocEvents[i]
        if (event.type !== lastDirection) continue
        if (event.triggerSwingIndex >= 0 && swings.length - event.triggerSwingIndex >= 3) {
          const sliced = swings.slice(event.triggerSwingIndex)
          const result = judgeByDefense(sliced, event)
          if (result !== null && result.state !== 'range') {
            const verifiedState = confirmWithEma(result.state, candles, emaPeriod, ctx)
            return buildOutput(verifiedState, result, emaPeriod, {
              period, swingMode, swingThreshold, minSwingSpan,
              chocAnchored: true,
            })
          }
        }
      }
    }

    // ── 无有效 CHoCH → 保守返回 range（不做全量分析，避免新旧趋势混合） ──
    return buildOutputFallback(swings, period, swingMode, swingThreshold, minSwingSpan, false)
  },
}

// ── HL/LH 防守判定 ──

interface DefenseResult {
  state: 'uptrend' | 'downtrend' | 'range'
  /** HL（上升）/ LH（下降）已确认的数量 */
  defenseLevels: number
  description: string
}

/**
 * 用 HL/LH 防守逻辑判定当前趋势。
 *
 * **上升趋势（bullish CHoCH）**：
 * 1. CHoCH 触发低点 = 第一个 HL
 * 2. 价格创新高后回调，若回调低点 > 当前 HL → 新 HL 成立
 * 3. 若任何低点 < 当前 HL → 防守破裂 → 趋势不确定
 * 4. 至少 1 个确认的 HL → 上升趋势
 *
 * **下降趋势（bearish CHoCH）**：对称逻辑用 LH。
 *
 * @param swings - CHoCH 触发点开始的摆动序列
 * @param choc - 触发本次判定的 CHoCH 事件
 */
function judgeByDefense(
  swings: Swing[],
  choc: CHoCHEvent,
): DefenseResult | null {
  if (swings.length < 3) return null

  if (choc.type === 'bullish') {
    return judgeUptrend(swings, choc)
  }
  return judgeDowntrend(swings, choc)
}

/** 上升趋势 HL 防守判定 */
function judgeUptrend(swings: Swing[], choc: CHoCHEvent): DefenseResult {
  if (swings[0].type !== 'low') return { state: 'range', defenseLevels: 0, description: '触发点不是低点' }

  let hl = swings[0].price
  let defenseCount = 1
  let lastHigh: number | null = null
  let mayBreak = false  // 标记疑似刺穿，等待下一个高点确认

  for (let i = 1; i < swings.length; i++) {
    const s = swings[i]
    if (s.type === 'high') {
      if (mayBreak && lastHigh !== null && s.price > lastHigh) {
        // 刺穿后创新高 → 假突破，防线恢复
        mayBreak = false
      }
      lastHigh = s.price
    } else {
      // s.type === 'low'
      if (s.price > hl) {
        hl = s.price
        defenseCount++
        lastHigh = null
        mayBreak = false
      } else if (s.price < hl) {
        mayBreak = true  // 疑似刺穿，等下个高点判断
      }
    }
  }

  // 序列结束后若仍处于疑似刺穿且无新高确认 → 防线破裂
  if (mayBreak) return { state: 'range', defenseLevels: defenseCount, description: `HL@{${hl.toFixed(4)}}被跌破且未收回` }

  // 振幅过滤：最后 HL 防线相对触发点的涨幅 < 5% → 噪声
  const triggerPrice = swings[0].price
  if ((hl - triggerPrice) / triggerPrice < 0.05) {
    return { state: 'range', defenseLevels: defenseCount, description: `HL推进不足(${((hl-triggerPrice)/triggerPrice*100).toFixed(1)}%)` }
  }

  return {
    state: defenseCount >= 2 ? 'uptrend' : 'range',
    defenseLevels: defenseCount,
    description: `HL@{${hl.toFixed(4)}}防线，已确认${defenseCount}级`,
  }
}

/** 下降趋势 LH 防守判定 */
function judgeDowntrend(swings: Swing[], choc: CHoCHEvent): DefenseResult {
  if (swings[0].type !== 'high') return { state: 'range', defenseLevels: 0, description: '触发点不是高点' }

  let lh = swings[0].price
  let defenseCount = 1
  let lastLow: number | null = null
  let mayBreak = false

  for (let i = 1; i < swings.length; i++) {
    const s = swings[i]
    if (s.type === 'low') {
      if (mayBreak && lastLow !== null && s.price < lastLow) {
        mayBreak = false
      }
      lastLow = s.price
    } else {
      if (s.price < lh) {
        lh = s.price
        defenseCount++
        lastLow = null
        mayBreak = false
      } else if (s.price > lh) {
        mayBreak = true
      }
    }
  }

  if (mayBreak) return { state: 'range', defenseLevels: defenseCount, description: `LH@{${lh.toFixed(4)}}被突破且未收回` }

  // 振幅过滤：触发高点到最后 LH 的跌幅 < 5% → 噪声
  const triggerPrice = swings[0].price
  if ((triggerPrice - lh) / triggerPrice < 0.05) {
    return { state: 'range', defenseLevels: defenseCount, description: `LH推进不足(${((triggerPrice-lh)/triggerPrice*100).toFixed(1)}%)` }
  }

  return {
    state: defenseCount >= 2 ? 'downtrend' : 'range',
    defenseLevels: defenseCount,
    description: `LH@{${lh.toFixed(4)}}防线，已确认${defenseCount}级`,
  }
}

// ── Fallback 输出（无 CHoCH 时） ──

function buildOutputFallback(
  swings: Swing[],
  period: number,
  swingMode: string,
  swingThreshold: number,
  minSwingSpan: number,
  _chocAnchored: boolean,
) {
  return {
    factorId: 'market-structure-v2',
    value: 0,
    confidence: 0,
    evidence: `震荡区间（${swings.length}个摆动点，未找到有效CHoCH）`,
    params: { period, swingMode, swingThreshold, minSwingSpan },
    timestamp: Date.now(),
  }
}

// ── 输出构造 ──

function buildOutput(
  verifiedState: MarketState,
  result: DefenseResult,
  emaPeriod: number,
  meta: { period: number; swingMode: string; swingThreshold: number; minSwingSpan: number; chocAnchored: boolean },
) {
  const stateLabel: Record<string, string> = { uptrend: '上升趋势', downtrend: '下降趋势', range: '震荡区间' }
  const emaInfo = emaPeriod > 0 ? `，EMA${emaPeriod}验证${verifiedState === result.state ? '通过' : '降级为震荡'}` : ''

  return {
    factorId: 'market-structure-v2',
    value: verifiedState === 'uptrend' ? 0.7 : verifiedState === 'downtrend' ? -0.7 : 0,
    confidence: 0.7,
    evidence: `${stateLabel[verifiedState]}（CHoCH锚定，${result.description}${emaInfo}）`,
    params: { period: meta.period, swingMode: meta.swingMode, swingThreshold: meta.swingThreshold, minSwingSpan: meta.minSwingSpan },
    timestamp: Date.now(),
  }
}
