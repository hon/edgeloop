import type { Candle } from '@hon/edgeloop-types'
import type { IndicatorResult } from '../core/types'

/**
 * Indicator 接口——纯计算，接收 K 线，返回数值序列，不做判断。
 */
export interface Indicator {
  id: string
  name: string
  description: string
  compute(candles: Candle[], params: Record<string, unknown>): IndicatorResult
}
