import { describe, it, expect } from 'vitest'
import { parseSymbol } from './symbol'

describe('parseSymbol', () => {
  it('parses ALPACA:BTC/USD into exchange, base, quote', () => {
    const result = parseSymbol('ALPACA:BTC/USD')
    expect(result).toEqual({ exchange: 'ALPACA', base: 'BTC', quote: 'USD' })
  })

  it('parses ALPACA:AAPL as stock without quote', () => {
    const result = parseSymbol('ALPACA:AAPL')
    expect(result).toEqual({ exchange: 'ALPACA', base: 'AAPL' })
  })

  it('parses BINANCE:ETH/USDT correctly', () => {
    const result = parseSymbol('BINANCE:ETH/USDT')
    expect(result).toEqual({ exchange: 'BINANCE', base: 'ETH', quote: 'USDT' })
  })
})
