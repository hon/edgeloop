import type { Candle } from '@hon/edgeloop-types'
import type { Rule } from '../types'

// ── 内部类型 ──

/** 摆动点：Zigzag 检测到的价格极值点 */
interface Swing {
  index: number
  price: number
  type: 'high' | 'low'
}

/** 结构点：基于摆动点标注的市场结构标签 */
interface StructurePoint {
  index: number
  price: number
  /** HH:更高高点, HL:更高低点, LH:更低高点, LL:更低低点 */
  type: 'HH' | 'HL' | 'LH' | 'LL'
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
 * 结构标注——将摆动点序列翻译为 HH/HL/LH/LL 结构标签。
 *
 * @see {@link market-structure.ts} 中的同名函数，保持一致的标注逻辑
 * @param swings - Zigzag 摆动点序列
 * @returns 结构点序列
 */
function buildStructure(swings: Swing[]): StructurePoint[] {
  const result: StructurePoint[] = []
  let lastHigh: number | null = null
  let lastLow: number | null = null

  for (const s of swings) {
    if (s.type === 'high') {
      if (lastHigh !== null) {
        result.push({
          index: s.index,
          price: s.price,
          type: s.price > lastHigh ? 'HH' : 'LH',
        })
      }
      lastHigh = s.price
    }

    if (s.type === 'low') {
      if (lastLow !== null) {
        result.push({
          index: s.index,
          price: s.price,
          type: s.price > lastLow ? 'HL' : 'LL',
        })
      }
      lastLow = s.price
    }
  }
  return result
}

// ══════════════════════════════════════════════
//  Rule 定义
// ══════════════════════════════════════════════

/**
 * 上升结构规则——通过 Zigzag 摆动点检测 HH/HL 上升趋势结构。
 *
 * 内部通过 ATR → Zigzag → 结构标注三步流程找出摆动点，
 * 检查最近的结构点序列中 HH 和 HL 是否占优，确认上升趋势。
 *
 * @param params.period - ATR 计算周期，默认 14
 * @param params.baseAtrMult - Zigzag 基准 ATR 倍数，默认 1.5
 * @param params.minPoints - 最少结构点数要求，默认 4
 */
export const risingStructureRule: Rule = {
  id: 'rising-structure',
  name: '上升结构',
  description: '检测上升趋势结构（HH/HL），连续更高高点和更高低点',
  type: 'template',
  evaluate(candles, params, _ctx) {
    const period = (params.period as number) ?? 14
    const baseAtrMult = (params.baseAtrMult as number) ?? 1.5
    const minPoints = (params.minPoints as number) ?? 4

    // 参数合法性门禁
    if (!Number.isFinite(period) || period < 1) return null
    if (!Number.isFinite(baseAtrMult) || baseAtrMult <= 0) return null
    if (!Number.isFinite(minPoints) || minPoints < 1) return null

    // 数据量门禁
    if (candles.length < period + minPoints) return null

    const atrMap = computeZigzagAtr(candles, period)
    const swings = zigzag(candles, atrMap, baseAtrMult)
    const structure = buildStructure(swings)

    const recent = structure.slice(-Math.min(10, structure.length))
    if (recent.length < minPoints) return null

    // 统计看多（HH/HL）和看空（LH/LL）的结构点数量
    let bullish = 0
    let bearish = 0
    let hhCount = 0
    let hlCount = 0

    for (const p of recent) {
      if (p.type === 'HH') { bullish++; hhCount++ }
      else if (p.type === 'HL') { bullish++; hlCount++ }
      else if (p.type === 'LH' || p.type === 'LL') bearish++
    }

    // 振幅门禁：价格区间过小不判定趋势
    const prices = recent.map(p => p.price)
    const maxPrice = Math.max(...prices)
    const minPrice = Math.min(...prices)
    const avgPrice = (maxPrice + minPrice) / 2
    if ((maxPrice - minPrice) / avgPrice < 0.005) return null

    // 看多点数必须显著多于看空点数
    const netRatio = (bullish - bearish) / Math.max(bullish + bearish, 1)
    if (netRatio <= 0) return null

    // 必须至少同时有 HH 和 HL 才确认上升结构
    if (hhCount < 1 || hlCount < 1) return null

    return {
      factorId: 'rising-structure',
      value: netRatio,
      confidence: netRatio,
      evidence: `上升结构（看多:${bullish}, 看空:${bearish}，HH:${hhCount}, HL:${hlCount}，最近${recent.length}个结构点）`,
      params: { period, baseAtrMult, minPoints },
      timestamp: Date.now(),
    }
  },
}
