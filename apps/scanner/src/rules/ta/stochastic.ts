import { Stochastic } from 'wickra'
import type { Candle } from '@hon/trading-agents-types'
import type { ScanRule } from '../types'

type StochSignal = 'oversold' | 'overbought' | 'cross_up' | 'cross_down'

const SIGNAL_LABELS: Record<StochSignal, string> = {
  oversold: '随机指标超卖',
  overbought: '随机指标超买',
  cross_up: '随机指标 K 线上穿 D 线',
  cross_down: '随机指标 K 线下穿 D 线',
}

/** 从 wickra 的平坦输出中提取 Stochastic 值 */
function extract(values: number[], idx: number): { k: number; d: number } | null {
  const i = idx * 2
  if (i + 1 >= values.length) return null
  return { k: values[i], d: values[i + 1] }
}

/**
 * 随机指标（Stochastic Oscillator, KD）规则。
 *
 * 支持四种信号：
 * - `oversold` — %K 低于阈值（默认 20）
 * - `overbought` — %K 高于阈值（默认 80）
 * - `cross_up` — %K 上穿 %D
 * - `cross_down` — %K 下穿 %D
 *
 * @param signal    - 信号类型（默认 oversold）
 * @param kPeriod   - K 线周期（默认 14）
 * @param kSlowing  - K 线平滑（默认 3）
 * @param dPeriod   - D 线平滑（默认 3）
 * @param threshold - 超买/超卖阈值（默认 20/80）
 */
export const stochasticRule: ScanRule = {
  id: 'stochastic',
  name: '随机指标 (KD)',
  description: '随机指标超买/超卖/交叉检测',

  evaluate(candles: Candle[], params: Record<string, unknown>): string | null {
    const signal = (params.signal as StochSignal) || 'oversold'
    const kPeriod = Number(params.kPeriod) || 14
    const kSlowing = Number(params.kSlowing) || 3
    const dPeriod = Number(params.dPeriod) || 3
    const threshold = Number(params.threshold) || (signal === 'oversold' ? 20 : 80)

    // Minimum candles: kPeriod + kSlowing + dPeriod
    const minCandles = kPeriod + kSlowing + dPeriod + 2
    if (candles.length < minCandles) return null

    const highs = candles.map((c) => c.high)
    const lows = candles.map((c) => c.low)
    const closes = candles.map((c) => c.close)

    const stoch = new Stochastic(kPeriod, kSlowing, dPeriod)
    const values = stoch.batch(highs, lows, closes)

    const lastIdx = candles.length - 1
    const cur = extract(values, lastIdx)
    if (!cur || cur.k === undefined || isNaN(cur.k)) return null

    switch (signal) {
      case 'oversold': {
        if (cur.k < threshold) {
          return `${SIGNAL_LABELS[signal]}: K(${kPeriod},${kSlowing}) = ${cur.k.toFixed(2)} < ${threshold}`
        }
        return null
      }

      case 'overbought': {
        if (cur.k > threshold) {
          return `${SIGNAL_LABELS[signal]}: K(${kPeriod},${kSlowing}) = ${cur.k.toFixed(2)} > ${threshold}`
        }
        return null
      }

      case 'cross_up': {
        if (lastIdx < 1) return null
        const prev = extract(values, lastIdx - 1)
        if (!prev || prev.d === undefined || isNaN(prev.d)) return null
        if (prev.k <= prev.d && cur.k > cur.d) {
          return `${SIGNAL_LABELS[signal]}: K(${cur.k.toFixed(2)}) 上穿 D(${cur.d.toFixed(2)})`
        }
        return null
      }

      case 'cross_down': {
        if (lastIdx < 1) return null
        const prev = extract(values, lastIdx - 1)
        if (!prev || prev.d === undefined || isNaN(prev.d)) return null
        if (prev.k >= prev.d && cur.k < cur.d) {
          return `${SIGNAL_LABELS[signal]}: K(${cur.k.toFixed(2)}) 下穿 D(${cur.d.toFixed(2)})`
        }
        return null
      }

      default:
        return null
    }
  },
}
