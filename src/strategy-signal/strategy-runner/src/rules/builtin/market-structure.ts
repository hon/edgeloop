import type { Candle } from '@hon/edgeloop-types'
import type { Rule, RuleContext } from '../types'

// ── 内部类型 ──

/** 摆动点：Zigzag 检测到的价格极值点 */
export interface Swing {
  index: number
  price: number
  type: 'high' | 'low'
}

/** 结构点：基于摆动点标注的市场结构标签 */
export interface StructurePoint {
  index: number
  price: number
  /** HH:更高高点, HL:更高低点, LH:更低高点, LL:更低低点 */
  type: 'HH' | 'HL' | 'LH' | 'LL'
}

/** 市场状态 */
export type MarketState = 'uptrend' | 'downtrend' | 'range'

// ── 内部 Helper ──

/**
 * 为 Zigzag 计算 ATR（True Range 的简单平均→滑动窗口，非 Wilder 平滑）。
 *
 * 使用与项目 `atr` indicator 不同的算法：初期用累积平均，后期用滑动窗口。
 * 这是为了 zigzag 能及时响应价格波动，避免 Wilder 平滑在大跳变后的滞后膨胀。
 * 结果数组长度与 candles 对齐，`arr[0]` 恒为 0。
 *
 * @param candles - K 线序列
 * @param period - ATR 周期，默认 14
 * @returns 长度 === candles.length 的 ATR 数组
 */
export function computeZigzagAtr(candles: Candle[], period: number = 14): number[] {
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
 * Zigzag 摆动点检测——支持 ATR 和百分比两种阈值模式。
 *
 * 从趋势起点开始跟踪价格变化，当反向运动超过阈值时确认前一个极值点。
 * 相邻摆动点必须间隔至少 `minSwingSpan` 根 K 线。
 *
 * @param candles - K 线序列
 * @param atrMap - candleIndex → ATR 的映射表（仅 atr 模式使用）
 * @param swingMode - 'atr' | 'percent'，阈值计算方式
 * @param swingThreshold - atr 模式：ATR 倍数；percent 模式：百分比（如 5 表示 5%）
 * @param minSwingSpan - 相邻摆动点间最少 K 线数
 * @returns 检测到的摆动点序列（交替 high/low）
 */
export function zigzag(
  candles: Candle[],
  atrMap: number[],
  swingMode: 'atr' | 'percent',
  swingThreshold: number,
  minSwingSpan: number,
): Swing[] {
  const swings: Swing[] = []
  if (candles.length < 2) return swings

  // 基准 ATR（仅 atr 模式使用）
  const validAtrs = atrMap.slice(-100).filter(v => v > 0)
  const avgAtr = validAtrs.length > 0
    ? validAtrs.reduce((a, b) => a + b, 0) / validAtrs.length
    : 1

  let lastSwingIndex = 0
  let lastSwingPrice = candles[0].close
  let lastConfirmedIndex = -minSwingSpan // 确保第一根可以确认
  let trend: 'up' | 'down' = 'up'

  for (let i = 1; i < candles.length; i++) {
    // 距离上一个 swing 不够 minSwingSpan 根 K 线 → 跳过
    if (i - lastConfirmedIndex < minSwingSpan) {
      if (trend === 'down') lastSwingPrice = Math.min(lastSwingPrice, candles[i].close)
      continue
    }

    const price = candles[i].close
    const move = price - lastSwingPrice
    const threshold = swingMode === 'percent'
      ? lastSwingPrice * (swingThreshold / 100)
      : (atrMap[i] || avgAtr) * swingThreshold * Math.min(2.0, Math.max(0.6, (atrMap[i] || avgAtr) / (avgAtr || 1)))

    if (trend === 'up') {
      if (move < -threshold) {
        swings.push({
          index: lastSwingIndex,
          price: candles[lastSwingIndex].high,
          type: 'high',
        })
        trend = 'down'
        lastConfirmedIndex = i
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
        lastConfirmedIndex = i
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
 * HH: 比上一个高点更高的高点，表示上升趋势延续
 * HL: 比上一个低点更高的低点，表示上升趋势回调
 * LH: 比上一个高点更低的高点，表示下降趋势反弹
 * LL: 比上一个低点更低的低点，表示下降趋势延续
 *
 * @param swings - Zigzag 摆动点序列
 * @returns 结构点序列
 */
export function buildStructure(swings: Swing[]): StructurePoint[] {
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

/**
 * 市场状态判断——基于结构点分布判定上升、下降或震荡。
 *
 * 引入两项抗噪优化：
 * 1. 振幅过滤：若价格振幅 < 0.5%，直接判定为震荡
 * 2. 计数差值容忍度：看多/看空点差至少 2 才判定为单边趋势
 *
 * @param structure - 结构点序列
 * @param minPoints - 最少结构点数要求
 * @returns 市场状态
 */
export function detectState(structure: StructurePoint[], minPoints: number): MarketState {
  const recent = structure.slice(-Math.min(10, structure.length))
  if (recent.length < minPoints) return 'range'

  let bullish = 0
  let bearish = 0
  let maxPrice = -Infinity
  let minPrice = Infinity

  for (const p of recent) {
    if (p.price > maxPrice) maxPrice = p.price
    if (p.price < minPrice) minPrice = p.price
    if (p.type === 'HH' || p.type === 'HL') bullish++
    if (p.type === 'LH' || p.type === 'LL') bearish++
  }

  const priceRange = maxPrice - minPrice
  const avgPrice = (maxPrice + minPrice) / 2

  // 振幅过小 → 震荡
  if (priceRange / avgPrice < 0.005) return 'range'

  const diff = bullish - bearish
  if (diff >= 2) return 'uptrend'
  if (diff <= -2) return 'downtrend'
  return 'range'
}

/**
 * EMA 趋势验证——确保价格在趋势方向上运行。
 *
 * 当 detectState 判为趋势时，检查收盘价是否站在均线正确一侧：
 * - 上升趋势：收盘价必须 > EMA，否则降级为震荡
 * - 下降趋势：收盘价必须 < EMA，否则降级为震荡
 *
 * @param state - detectState 的结果
 * @param candles - K 线序列
 * @param emaPeriod - EMA 周期（>0 启用，0 跳过）
 * @param ctx - 规则计算上下文（用于计算 EMA）
 * @returns 修正后的市场状态
 */
export function confirmWithEma(
  state: MarketState,
  candles: Candle[],
  emaPeriod: number,
  ctx: RuleContext,
): MarketState {
  if (emaPeriod <= 0 || state === 'range') return state

  const emaResult = ctx.compute('ema', candles, { period: emaPeriod })
  if (!emaResult || emaResult.values.length === 0) return state

  const lastClose = candles[candles.length - 1].close
  const lastEma = emaResult.values[emaResult.values.length - 1]

  if (state === 'uptrend' && lastClose <= lastEma) return 'range'
  if (state === 'downtrend' && lastClose >= lastEma) return 'range'
  return state
}

// ══════════════════════════════════════════════
//  Rule 定义
// ══════════════════════════════════════════════

/**
 * 市场结构规则——通过 Zigzag 摆动点 + EMA 趋势验证检测上升、下降、震荡三种市场结构。
 *
 * 内部通过 ATR 指标计算动态阈值、Zigzag 识别摆动高低点、
 * 结构标注（HH/HL/LH/LL）、趋势判定、EMA 均线验证五步流程产出市场状态判断。
 *
 * @param params.period - ATR 计算周期，默认 14
 * @param params.swingMode - 摆动阈值模式：'atr'（ATR 倍数）| 'percent'（价格百分比），默认 'atr'
 * @param params.swingThreshold - 摆动阈值：atr 模式默认 1.5，percent 模式默认 5（即 5%）
 * @param params.minSwingSpan - 相邻摆动点最少 K 线间隔，默认 3
 * @param params.minPoints - 最少结构点数要求，默认 4
 * @param params.emaPeriod - EMA 趋势验证周期，默认 0（禁用）。>0 时要求价格站在趋势正确一侧
 *
 * @example
 * ```ts
 * // 百分比模式：5% 回调确认摆动，至少间隔 3 根 K 线
 * const result = marketStructureRule.evaluate(candles, {
 *   swingMode: 'percent', swingThreshold: 5, minSwingSpan: 3, emaPeriod: 20
 * }, ctx)
 * ```
 */
export const marketStructureRule: Rule = {
  id: 'market-structure',
  name: '市场结构',
  description: '通过 Zigzag 摆动点检测上升趋势、下降趋势和震荡区间',
  evaluate(candles, params, ctx) {
    const period = (params.period as number) ?? 14
    const swingMode = ((params.swingMode as string) ?? 'atr') as 'atr' | 'percent'
    const swingThreshold = (params.swingThreshold as number)
      ?? (params.baseAtrMult as number) // 兼容旧参数
      ?? (swingMode === 'percent' ? 5 : 1.5)
    const minSwingSpan = (params.minSwingSpan as number) ?? 3
    const minPoints = (params.minPoints as number) ?? 4
    const emaPeriod = (params.emaPeriod as number) ?? 0

    // 参数合法性门禁
    if (!Number.isFinite(period) || period < 1) return null
    if (!Number.isFinite(swingThreshold) || swingThreshold <= 0) return null
    if (!Number.isFinite(minSwingSpan) || minSwingSpan < 1) return null
    if (!Number.isFinite(minPoints) || minPoints < 1) return null

    // 数据量门禁：ATR 初始化 + minPoints 建立足够的结构点
    if (candles.length < period + minPoints) return null

    const atrMap = computeZigzagAtr(candles, period)
    const swings = zigzag(candles, atrMap, swingMode, swingThreshold, minSwingSpan)
    const structure = buildStructure(swings)
    const state = detectState(structure, minPoints)
    const verifiedState = confirmWithEma(state, candles, emaPeriod, ctx)

    // 置信度：看多/看空点的净优势比
    let bullish = 0
    let bearish = 0
    const recent = structure.slice(-Math.min(10, structure.length))
    for (const p of recent) {
      if (p.type === 'HH' || p.type === 'HL') bullish++
      if (p.type === 'LH' || p.type === 'LL') bearish++
    }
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

    const emaInfo = emaPeriod > 0 ? `，EMA${emaPeriod}验证${verifiedState === state ? '通过' : '降级为震荡'}` : ''

    return {
      factorId: 'market-structure',
      value: valueMap[verifiedState],
      confidence: verifiedState === 'range' && state !== 'range' ? 0 : confidence,
      evidence: `${stateLabel[verifiedState]}（看多:${bullish}, 看空:${bearish}，最近${Math.min(10, structure.length)}个结构点${emaInfo}）`,
      params: { period, swingMode, swingThreshold, minSwingSpan, minPoints, ...(emaPeriod > 0 ? { emaPeriod } : {}) },
      timestamp: Date.now(),
    }
  },
}
