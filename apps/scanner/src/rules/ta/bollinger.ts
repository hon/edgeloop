import { BollingerBands } from 'wickra'
import type { Candle } from '@hon/trading-agents-types'
import type { ScanRule } from '../types'

type BbSignal = 'breakout_upper' | 'breakout_lower' | 'squeeze'

const SIGNAL_LABELS: Record<string, string> = {
  breakout_upper: '突破布林带上轨',
  breakout_lower: '跌破布林带下轨',
  squeeze: '布林带收窄',
}

/** 从 wickra 的平坦输出中提取布林带值 */
function extractBb(
  values: number[],
  idx: number,
): { upper: number; middle: number; lower: number; bandwidth: number } | null {
  // 输出格式: [upper, middle, lower, bandwidth, ...] 每 4 个一组
  const i = idx * 4
  if (i + 3 >= values.length) return null
  return {
    upper: values[i],
    middle: values[i + 1],
    lower: values[i + 2],
    bandwidth: values[i + 3],
  }
}

/**
 * 布林带（Bollinger Bands）规则。
 *
 * 支持三种信号：
 * - `breakout_upper` — 最新收盘价突破上轨
 * - `breakout_lower` — 最新收盘价跌破下轨
 * - `squeeze` — 带宽（bandwidth）低于阈值，指示低波动
 *
 * @param signal            - 信号类型（默认 breakout_upper）
 * @param period            - 布林带周期（默认 20）
 * @param stddev            - 标准差倍数（默认 2）
 * @param bandwidthThreshold - squeeze 判定阈值（默认 0.05，即带宽 / 中轨 < 5%）
 */
export const bollingerRule: ScanRule = {
  id: 'bollinger',
  name: '布林带',
  description: '布林带突破 / 收窄检测',

  evaluate(candles: Candle[], params: Record<string, unknown>): string | null {
    const signal = (params.signal as BbSignal) || 'breakout_upper'
    const period = Number(params.period) || 20
    const stddev = Number(params.stddev) || 2
    const bandwidthThreshold = Number(params.bandwidthThreshold) || 0.05

    if (candles.length < period + 2) return null

    const closes = candles.map((c) => c.close)
    const bb = new BollingerBands(period, stddev)
    const values = bb.batch(closes)

    const bb_last = extractBb(values, values.length / 4 - 1)
    if (!bb_last) return null

    switch (signal) {
      case 'breakout_upper': {
        const lastClose = candles[candles.length - 1].close
        if (lastClose >= bb_last.upper) {
          return `${SIGNAL_LABELS[signal]}: 收盘价 ${lastClose.toFixed(2)} ≥ 上轨 ${bb_last.upper.toFixed(2)}`
        }
        return null
      }

      case 'breakout_lower': {
        const lastClose = candles[candles.length - 1].close
        if (lastClose <= bb_last.lower) {
          return `${SIGNAL_LABELS[signal]}: 收盘价 ${lastClose.toFixed(2)} ≤ 下轨 ${bb_last.lower.toFixed(2)}`
        }
        return null
      }

      case 'squeeze': {
        const bwRatio = bb_last.bandwidth / bb_last.middle
        if (bwRatio < bandwidthThreshold) {
          return `${SIGNAL_LABELS[signal]}: 带宽/中轨 = ${(bwRatio * 100).toFixed(2)}% < ${(bandwidthThreshold * 100).toFixed(0)}%`
        }
        return null
      }

      default:
        return null
    }
  },
}
