import type { Candle } from '@hon/edgeloop-types'
import { computeZigzagAtr, type Swing } from './zigzag-utils'

// Re-export Swing for convenience
export type { Swing } from './zigzag-utils'

/**
 * Zigzag V2 摆动点检测——支持 ATR 和百分比两种阈值模式。
 *
 * **与 v1 的核心差异**：v2 在趋势中**跟踪运行极值**：
 * - 上升趋势中，`lastSwingPrice` 跟踪最高价
 * - 下降趋势中，`lastSwingPrice` 跟踪最低价
 *
 * 这样当价格从运行极值反向突破阈值时，摆动点定位在正确的极值蜡烛上，
 * 而非锚死在趋势起点。解决了「大涨后深回调但锚点太低」导致漏检的问题。
 *
 * @param candles - K 线序列
 * @param atrMap - candleIndex → ATR 的映射表（仅 atr 模式使用）
 * @param swingMode - 'atr' | 'percent'，阈值计算方式
 * @param swingThreshold - atr 模式：ATR 倍数；percent 模式：百分比（如 5 表示 5%）
 * @param minSwingSpan - 相邻摆动点间最少 K 线数
 * @returns 检测到的摆动点序列（交替 high/low）
 */
export function zigzagV2(
  candles: Candle[],
  atrMap: number[],
  swingMode: 'atr' | 'percent',
  swingThreshold: number,
  minSwingSpan: number,
): Swing[] {
  const swings: Swing[] = []
  if (candles.length < 2) return swings

  const validAtrs = atrMap.slice(-100).filter(v => v > 0)
  const avgAtr = validAtrs.length > 0
    ? validAtrs.reduce((a, b) => a + b, 0) / validAtrs.length
    : 1

  let lastSwingIndex = 0
  let lastSwingPrice = candles[0].close
  let lastConfirmedIndex = -minSwingSpan
  let trend: 'up' | 'down' = 'up'

  for (let i = 1; i < candles.length; i++) {
    if (i - lastConfirmedIndex < minSwingSpan) {
      if (trend === 'down') lastSwingPrice = Math.min(lastSwingPrice, candles[i].close)
      continue
    }

    const price = candles[i].close

    // V2: 跟踪运行极值——上升趋势记录最高价，下降趋势记录最低价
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
