import { interval } from '@hon/trading-agents-types'
import { describe, expect, it } from 'vitest'
import { intervalToOkxBar, okxCandleRowToCandle, okxCandlesToCandles, parseSymbol } from './mappers'

describe('parseSymbol', () => {
  it('extracts instId from OKX:BTC-USDT-SWAP', () => {
    expect(parseSymbol('OKX:BTC-USDT-SWAP')).toBe('BTC-USDT-SWAP')
  })

  it('throws on invalid format', () => {
    expect(() => parseSymbol('invalid')).toThrow('无效的 OKX 符号格式')
  })

  it('throws on OKX: with empty instId', () => {
    expect(() => parseSymbol('OKX:')).toThrow('无效的 OKX 符号格式')
  })
})

describe('intervalToOkxBar', () => {
  it('converts lowercase interval to OKX bar format', () => {
    expect(intervalToOkxBar(interval('1m'))).toBe('1m')
    expect(intervalToOkxBar(interval('5m'))).toBe('5m')
    expect(intervalToOkxBar(interval('1h'))).toBe('1H')
    expect(intervalToOkxBar(interval('4h'))).toBe('4H')
    expect(intervalToOkxBar(interval('1d'))).toBe('1D')
    expect(intervalToOkxBar(interval('1w'))).toBe('1W')
  })
})

describe('okxCandleRowToCandle', () => {
  it('converts OKX row to Candle', () => {
    const row = [
      '1780732800000',
      '60971.5',
      '61476.8',
      '60841.7',
      '61330.5',
      '347585.44',
      '3475.8544',
      '212820783.40972',
      '0',
    ]
    const result = okxCandleRowToCandle(row, interval('1h'))
    expect(result).toEqual({
      interval: '1h',
      open: 60971.5,
      high: 61476.8,
      low: 60841.7,
      close: 61330.5,
      volume: 347585.44,
    })
  })
})

describe('okxCandlesToCandles', () => {
  it('converts multiple OKX rows to Candle[]', () => {
    const rows = [
      [
        '1780732800000',
        '60971.5',
        '61476.8',
        '60841.7',
        '61330.5',
        '347585.44',
        '3475.8544',
        '212820783.40972',
        '0',
      ],
      [
        '1780729200000',
        '60757.7',
        '61206.2',
        '60700.1',
        '60971.6',
        '389860.86',
        '3898.6086',
        '237682079.02167',
        '1',
      ],
    ]
    const result = okxCandlesToCandles(rows, interval('1h'))
    expect(result).toHaveLength(2)
    expect(result[0].open).toBe(60971.5)
    expect(result[1].open).toBe(60757.7)
  })

  it('returns empty array for empty input', () => {
    expect(okxCandlesToCandles([], interval('1h'))).toEqual([])
  })
})
