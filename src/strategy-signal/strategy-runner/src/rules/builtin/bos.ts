import type { Candle } from '@hon/edgeloop-types'
import type { Rule } from '../types'

// ── 内部类型 ──

/** 摆动点：Zigzag 检测到的价格极值点 */
interface Swing {
  index: number
  price: number
  type: 'high' | 'low'
}

// ── 内部 Helper ──

/**
 * 为 Zigzag 计算 ATR（True Range 的简单平均→滑动窗口，非 Wilder 平滑）。
 *
 * @see {@link market-structure.ts} 中的同名函数，保持一致的 ATR 算法
 * @param candles - K 线序列
 * @param period - ATR 周期，默认 14
 * @returns 长度 === candles.length 的 ATR 数组
 */
function computeZigzagAtr(candles: Candle[], period: number = 14): number[] {
  const arr: number[] = new Array(candles.length).fill(0)
  if (candles.length < 2) return arr

  const trCache: number[] = new Array(candles.length).fill(0)
  let sum = 0

  for (let i = 1; i < candles.length; i++) {
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close),
    )
    trCache[i] = tr

    if (i <= period) {
      sum += tr
      arr[i] = sum / i
    } else {
      sum += tr - trCache[i - period]
      arr[i] = sum / period
    }
  }
  return arr
}

/**
 * Zigzag 摆动点检测——基于 ATR 动态阈值识别价格极值点。
 *
 * @see {@link market-structure.ts} 中的同名函数，保持一致的摆动检测逻辑
 * @param candles - K 线序列
 * @param atrMap - candleIndex → ATR 的映射表
 * @param baseAtrMult - 基准 ATR 倍数
 * @returns 检测到的摆动点序列（交替 high/low）
 */
function zigzag(candles: Candle[], atrMap: number[], baseAtrMult: number): Swing[] {
  const swings: Swing[] = []

  const validAtrs = atrMap.slice(-100).filter(v => v > 0)
  const avgAtr = validAtrs.length > 0
    ? validAtrs.reduce((a, b) => a + b, 0) / validAtrs.length
    : 1

  let lastSwingIndex = 0
  let lastSwingPrice = candles[0].close
  let trend: 'up' | 'down' = 'up'

  for (let i = 1; i < candles.length; i++) {
    const currentAtr = atrMap[i] || avgAtr
    const volatilityFactor = currentAtr / (avgAtr || 1)
    const clampedFactor = Math.min(2.0, Math.max(0.6, volatilityFactor))
    const threshold = currentAtr * baseAtrMult * clampedFactor

    const price = candles[i].close
    const move = price - lastSwingPrice

    if (trend === 'up') {
      if (move < -threshold) {
        swings.push({
          index: lastSwingIndex,
          price: candles[lastSwingIndex].high,
          type: 'high',
        })
        trend = 'down'
        lastSwingIndex = i
        lastSwingPrice = price
      }
    } else {
      if (move > threshold) {
        swings.push({
          index: lastSwingIndex,
          price: candles[lastSwingIndex].low,
          type: 'low',
        })
        trend = 'up'
        lastSwingIndex = i
        lastSwingPrice = price
      }
    }
  }
  return swings
}

/**
 * 趋势结构破坏检测——在 Zigzag 摆动点中寻找最后两个同类型摆动点，
 * 判断当前价格是否突破了前一个同类型摆动点（Break of Structure, BoS）。
 *
 * **修正说明**：原始代码取 `swings[n-1]` 与 `swings[n-2]`（连续摆动点），
 * 但 Zigzag 输出的摆动点始终交替（high/low/high/low...），
 * 相邻摆动点类型必然不同，导致 BoS 检测从未触发。
 * 修正为取最后两个**同类型**摆动点（最后两个 high 或最后两个 low）。
 *
 * @param candles - K 线序列
 * @param swings - Zigzag 摆动点序列
 * @returns 结构破坏检测结果
 */
function detectBreakOfStructure(
  candles: Candle[],
  swings: Swing[],
): { broken: boolean; direction: 'up' | 'down' | null } {
  // 至少需要 3 个摆动点才可能包含 2 个同类型
  if (swings.length < 3) return { broken: false, direction: null }

  const currentPrice = candles[candles.length - 1].close

  // 取最后两个高点
  const highs = swings.filter(s => s.type === 'high').slice(-2)
  if (highs.length === 2) {
    const [prevHigh, lastHigh] = highs
    // 下降趋势中（前高 > 后高），若当前价格突破前高 → 向上结构破坏
    if (lastHigh.price < prevHigh.price && currentPrice > prevHigh.price) {
      return { broken: true, direction: 'up' }
    }
  }

  // 取最后两个低点
  const lows = swings.filter(s => s.type === 'low').slice(-2)
  if (lows.length === 2) {
    const [prevLow, lastLow] = lows
    // 上升趋势中（前低 < 后低），若当前价格跌破前低 → 向下结构破坏
    if (lastLow.price > prevLow.price && currentPrice < prevLow.price) {
      return { broken: true, direction: 'down' }
    }
  }

  return { broken: false, direction: null }
}

// ══════════════════════════════════════════════
//  Rule 定义
// ══════════════════════════════════════════════

/**
 * 结构破坏规则——检测趋势结构破坏（Break of Structure, BoS）。
 *
 * 内部通过 ATR → Zigzag 识别摆动点，取最后两个同类型摆动点判断当前价格
 * 是否突破了前一个同类型摆动点，从而识别趋势结构破坏。
 * - 向上结构破坏（下降趋势中的高点被突破）→ LONG
 * - 向下结构破坏（上升趋势中的低点被跌破）→ SHORT
 *
 * @param params.period - ATR 计算周期，默认 14
 * @param params.baseAtrMult - Zigzag 基准 ATR 倍数，默认 1.5
 *
 * @example
 * ```ts
 * const result = bosRule.evaluate(candles, {}, ctx)
 * // result?.verdict → 'LONG' | 'SHORT'
 * // result?.confidence → 0.7
 * ```
 */
export const bosRule: Rule = {
  id: 'bos',
  name: '结构破坏',
  description: '检测趋势结构破坏（BoS），向上突破看多，向下突破看空',
  evaluate(candles, params, _ctx) {
    const period = (params.period as number) ?? 14
    const baseAtrMult = (params.baseAtrMult as number) ?? 1.5

    // 参数合法性门禁：防止除零、负阈值、反向信号
    if (!Number.isFinite(period) || period < 1) return null
    if (!Number.isFinite(baseAtrMult) || baseAtrMult <= 0) return null

    // 数据量门禁：ATR 初始化 + 至少产生 3 个摆动点所需的空间
    if (candles.length < period + 3) return null

    const atrMap = computeZigzagAtr(candles, period)
    const swings = zigzag(candles, atrMap, baseAtrMult)

    if (swings.length < 3) return null

    const bos = detectBreakOfStructure(candles, swings)
    if (!bos.broken || !bos.direction) return null

    const verdict = bos.direction === 'up' ? ('LONG' as const) : ('SHORT' as const)
    const directionLabel = bos.direction === 'up' ? '向上' : '向下'

    return {
      ruleId: 'bos',
      verdict,
      confidence: 0.7,
      evidence: `结构破坏${directionLabel}突破（${swings.length}个摆动点）`,
      params: { period, baseAtrMult },
      timestamp: Date.now(),
    }
  },
}
