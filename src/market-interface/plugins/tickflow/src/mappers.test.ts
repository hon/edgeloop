import { interval } from '@hon/trading-agents-types'
import { describe, expect, it } from 'vitest'
import { compactKlineToCandles, instrumentToSymbol, toTickflowSymbol } from './mappers'

describe('compactKlineToCandles', () => {
  it('converts compact kline data to Candle array', () => {
    const result = compactKlineToCandles(
      {
        timestamp: [1000, 2000],
        open: [10, 11],
        high: [12, 13],
        low: [9, 10],
        close: [11, 12],
        volume: [100, 200],
        amount: [1000, 2200],
      },
      interval('1d'),
    )
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({
      interval: '1d',
      open: 10,
      high: 12,
      low: 9,
      close: 11,
      volume: 100,
    })
    expect(result[1]).toEqual({
      interval: '1d',
      open: 11,
      high: 13,
      low: 10,
      close: 12,
      volume: 200,
    })
  })

  it('returns empty array for empty data', () => {
    const result = compactKlineToCandles(
      { timestamp: [], open: [], high: [], low: [], close: [], volume: [], amount: [] },
      interval('1d'),
    )
    expect(result).toEqual([])
  })
})

describe('toTickflowSymbol', () => {
  it('converts unified format to TickFlow symbol', () => {
    expect(toTickflowSymbol('SH:600519')).toBe('600519.SH')
  })

  it('converts Shenzhen stock symbol', () => {
    expect(toTickflowSymbol('SZ:000001')).toBe('000001.SZ')
  })
})

describe('instrumentToSymbol', () => {
  it('converts A-share stock instrument to SymbolDescriptor', () => {
    const result = instrumentToSymbol({
      symbol: '600000.SH',
      name: '浦发银行',
      exchange: 'SH',
      code: '600000',
      region: 'CN',
      type: 'stock',
    })
    expect(result).toEqual({
      exchange: 'SH',
      base: '600000.SH',
    })
  })

  it('converts Shenzhen stock instrument', () => {
    const result = instrumentToSymbol({
      symbol: '000001.SZ',
      name: '平安银行',
      exchange: 'SZ',
      code: '000001',
      region: 'CN',
      type: 'stock',
    })
    expect(result).toEqual({
      exchange: 'SZ',
      base: '000001.SZ',
    })
  })
})
