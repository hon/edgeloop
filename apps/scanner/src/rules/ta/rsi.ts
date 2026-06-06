import { RSI } from 'wickra'
import type { Candle } from '@hon/trading-agents-types'
import type { ScanRule } from '../types'

/**
 * RSI（相对强弱指数）规则。
 *
 * 当最新 K 线的 RSI 值低于 min 阈值（超卖）或高于 max 阈值（超买）时匹配。
 *
 * @param period - RSI 计算周期（默认 14）
 * @param min    - 下限阈值，RSI 低于此值时触发（默认不限制）
 * @param max    - 上限阈值，RSI 高于此值时触发（默认不限制）
 */
export const rsiRule: ScanRule = {
  id: 'rsi',
  name: 'RSI',
  description: 'RSI 超买/超卖检测',

  evaluate(candles: Candle[], params: Record<string, unknown>): string | null {
    const period = Number(params.period) || 14
    const min = params.min !== undefined ? Number(params.min) : undefined
    const max = params.max !== undefined ? Number(params.max) : undefined

    if (candles.length <= period) return null

    const closes = candles.map((c) => c.close)
    const rsi = new RSI(period)
    const values = rsi.batch(closes)

    const lastRsi = values[values.length - 1]
    if (lastRsi === undefined || isNaN(lastRsi)) return null

    if (min !== undefined && lastRsi < min) {
      return `RSI(${period}) = ${lastRsi.toFixed(2)}，低于超卖阈值 ${min}`
    }

    if (max !== undefined && lastRsi > max) {
      return `RSI(${period}) = ${lastRsi.toFixed(2)}，高于超买阈值 ${max}`
    }

    return null
  },
}
