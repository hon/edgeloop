import type { Interval, SymbolDescriptor, Candle } from '@hon/trading-agents-types'
import type { CompactKlineData, Instrument } from './types'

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

export function instrumentToSymbol(instrument: Instrument): SymbolDescriptor {
  return {
    exchange: instrument.exchange,
    base: instrument.symbol,
  }
}
