import { MACD } from 'wickra'
import type { Candle } from '@hon/trading-agents-types'
import type { ScanRule } from '../types'

type MacdSignal = 'golden_cross' | 'death_cross' | 'histogram_positive' | 'histogram_negative'

const SIGNAL_LABELS: Record<MacdSignal, string> = {
  golden_cross: 'MACD 金叉',
  death_cross: 'MACD 死叉',
  histogram_positive: 'MACD 柱线翻正',
  histogram_negative: 'MACD 柱线翻负',
}

/**
 * MACD（指数平滑异同移动平均线）规则。
 *
 * 支持四种信号：
 * - `golden_cross` — MACD 线上穿信号线
 * - `death_cross` — MACD 线下穿信号线
 * - `histogram_positive` — 柱线（MACD - 信号）为正
 * - `histogram_negative` — 柱线（MACD - 信号）为负
 *
 * @param signal       - 信号类型（默认 histogram_positive）
 * @param fastPeriod   - 快线周期（默认 12）
 * @param slowPeriod   - 慢线周期（默认 26）
 * @param signalPeriod - 信号线周期（默认 9）
 */
export const macdRule: ScanRule = {
  id: 'macd',
  name: 'MACD',
  description: 'MACD 金叉/死叉/柱线方向检测',

  evaluate(candles: Candle[], params: Record<string, unknown>): string | null {
    const signal = (params.signal as MacdSignal) || 'histogram_positive'
    const fastPeriod = Number(params.fastPeriod) || 12
    const slowPeriod = Number(params.slowPeriod) || 26
    const signalPeriod = Number(params.signalPeriod) || 9

    // Minimum candles: slow period + signal period (for signal line to stabilize)
    const minCandles = slowPeriod + signalPeriod + 2
    if (candles.length < minCandles) return null

    const closes = candles.map((c) => c.close)
    const macd = new MACD(fastPeriod, slowPeriod, signalPeriod)
    const values = macd.batch(closes)

    const wp = macd.warmupPeriod()
    const lastIdx = candles.length - 1

    // Extract values from flat array: [macd, signal, histogram] repeating
    const getMacd = (i: number) => values[i * 3]
    const getSignal = (i: number) => values[i * 3 + 1]
    const getHistogram = (i: number) => values[i * 3 + 2]

    const lastMacd = getMacd(lastIdx)
    const lastSignal = getSignal(lastIdx)
    const lastHist = getHistogram(lastIdx)

    if (lastMacd === undefined || isNaN(lastMacd)) return null

    switch (signal) {
      case 'histogram_positive': {
        if (lastHist > 0) {
          return `${SIGNAL_LABELS[signal]}: MACD(${fastPeriod},${slowPeriod},${signalPeriod}) 柱线 = ${lastHist.toFixed(4)} > 0`
        }
        return null
      }

      case 'histogram_negative': {
        if (lastHist < 0) {
          return `${SIGNAL_LABELS[signal]}: MACD(${fastPeriod},${slowPeriod},${signalPeriod}) 柱线 = ${lastHist.toFixed(4)} < 0`
        }
        return null
      }

      case 'golden_cross': {
        if (lastIdx < wp + 1) return null
        const prevMacd = getMacd(lastIdx - 1)
        const prevSignal = getSignal(lastIdx - 1)
        if (prevMacd === undefined || isNaN(prevMacd) || prevSignal === undefined || isNaN(prevSignal)) return null
        // Golden cross: previous macd <= previous signal, current macd > current signal
        if (prevMacd <= prevSignal && lastMacd > lastSignal) {
          return `${SIGNAL_LABELS[signal]}: MACD(${lastMacd.toFixed(4)}) 上穿信号线 (${lastSignal.toFixed(4)})`
        }
        return null
      }

      case 'death_cross': {
        if (lastIdx < wp + 1) return null
        const prevMacd = getMacd(lastIdx - 1)
        const prevSignal = getSignal(lastIdx - 1)
        if (prevMacd === undefined || isNaN(prevMacd) || prevSignal === undefined || isNaN(prevSignal)) return null
        // Death cross: previous macd >= previous signal, current macd < current signal
        if (prevMacd >= prevSignal && lastMacd < lastSignal) {
          return `${SIGNAL_LABELS[signal]}: MACD(${lastMacd.toFixed(4)}) 下穿信号线 (${lastSignal.toFixed(4)})`
        }
        return null
      }

      default:
        return null
    }
  },
}
