import type { Candle, Interval, SymbolDescriptor } from '@hon/trading-agents-types'
import { parseSymbol } from '@hon/trading-agents-types'
import type { CompactKlineData, Instrument } from './types'

/**
 * 将统一交易对格式转换为 TickFlow API 的符号格式。
 *
 * 统一格式: `EXCHANGE:BASE`（如 `SH:600519`）
 * TickFlow 格式: `BASE.EXCHANGE`（如 `600519.SH`）
 *
 * @param symbol - 统一交易对格式
 * @returns TickFlow API 符号格式
 *
 * @example
 * ```ts
 * toTickflowSymbol('SH:600519')   // => '600519.SH'
 * toTickflowSymbol('SZ:000001')   // => '000001.SZ'
 * ```
 */
export function toTickflowSymbol(symbol: string): string {
  const desc = parseSymbol(symbol)
  return `${desc.base}.${desc.exchange}`
}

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
