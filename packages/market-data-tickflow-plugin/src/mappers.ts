import type { Candle, Interval, SymbolDescriptor } from '@hon/trading-agents-types'
import type { CompactKlineData, Instrument } from './types'

/**
 * 将 TickFlow 紧凑 K 线数据转换为统一 Candle 数组。
 *
 * 列式结构（每个字段是等长数组）转为行式 Candle 对象列表，
 * 按数组下标一一对应。
 *
 * @param data - 紧凑格式 K 线数据
 * @param intervalVal - K 线周期
 * @returns 统一 Candle 数组
 */
export function compactKlineToCandles(data: CompactKlineData, intervalVal: Interval): Candle[] {
  const result: Candle[] = []
  for (let i = 0; i < data.timestamp.length; i++) {
    result.push({
      interval: intervalVal,
      open: data.open[i],
      high: data.high[i],
      low: data.low[i],
      close: data.close[i],
      volume: data.volume[i],
    })
  }
  return result
}

/**
 * 将 TickFlow 交易品种信息转换为统一 SymbolDescriptor。
 *
 * @param instrument - TickFlow 品种信息
 * @returns 统一交易对描述符
 */
export function instrumentToSymbol(instrument: Instrument): SymbolDescriptor {
  return {
    exchange: instrument.exchange,
    base: instrument.symbol,
  }
}
