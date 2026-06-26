import type { Candle } from '@hon/edgeloop-types'

// ── 内部类型 ──

/** 摆动点：Zigzag 检测到的价格极值点 */
export interface Swing {
  index: number
  price: number
  type: 'high' | 'low'
}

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

    // 跟踪运行极值：上升趋势中记录最高点，下降趋势中记录最低点。
    // 这样当价格从极值反向突破阈值时，能在正确的摆动点确认。
    if (trend === 'up' && price > lastSwingPrice) {
      lastSwingPrice = price
      lastSwingIndex = i
    } else if (trend === 'down' && price < lastSwingPrice) {
      lastSwingPrice = price
      lastSwingIndex = i
    }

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
