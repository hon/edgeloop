import type { Candle, Interval } from '@hon/trading-agents-types'
import type { OkxCandleRow } from './types'

export function parseSymbol(symbol: string): string {
  const parts = symbol.split(':')
  if (parts.length !== 2 || parts[0] !== 'OKX' || !parts[1]) {
    throw new Error('无效的 OKX 符号格式，期望 OKX:INST_ID')
  }
  return parts[1]
}

export function intervalToOkxBar(interval: Interval): string {
  return interval.replace(/([hdw])$/, (_, c: string) => c.toUpperCase())
}

export function okxCandleRowToCandle(row: OkxCandleRow | string[], interval: Interval): Candle {
  return {
    interval,
    open: Number.parseFloat(row[1]),
    high: Number.parseFloat(row[2]),
    low: Number.parseFloat(row[3]),
    close: Number.parseFloat(row[4]),
    volume: Number.parseFloat(row[5]),
  }
}

export function okxCandlesToCandles(rows: string[][], interval: Interval): Candle[] {
  return rows.map((row) => okxCandleRowToCandle(row, interval))
}
