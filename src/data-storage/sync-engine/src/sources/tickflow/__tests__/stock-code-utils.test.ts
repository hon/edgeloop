import { describe, it, expect } from 'vitest'
import { getAStockSuffix } from '../stock-code-utils'

describe('getAStockSuffix', () => {
  it('上交所主板 → .SH', () => {
    expect(getAStockSuffix('600519')).toBe('600519.SH')
    expect(getAStockSuffix('601318')).toBe('601318.SH')
    expect(getAStockSuffix('603259')).toBe('603259.SH')
    expect(getAStockSuffix('605111')).toBe('605111.SH')
  })

  it('上交所科创板 → .SH', () => {
    expect(getAStockSuffix('688981')).toBe('688981.SH')
    expect(getAStockSuffix('689009')).toBe('689009.SH')
  })

  it('深交所主板 → .SZ', () => {
    expect(getAStockSuffix('000001')).toBe('000001.SZ')
    expect(getAStockSuffix('001979')).toBe('001979.SZ')
    expect(getAStockSuffix('002415')).toBe('002415.SZ')
  })

  it('深交所创业板 → .SZ', () => {
    expect(getAStockSuffix('300750')).toBe('300750.SZ')
    expect(getAStockSuffix('301039')).toBe('301039.SZ')
  })

  it('北交所 → .BJ', () => {
    expect(getAStockSuffix('831445')).toBe('831445.BJ')
    expect(getAStockSuffix('430047')).toBe('430047.BJ')
    expect(getAStockSuffix('833819')).toBe('833819.BJ')
  })

  it('已带后缀的不重复处理', () => {
    expect(getAStockSuffix('600519.SH')).toBe('600519.SH')
    expect(getAStockSuffix('000001.SZ')).toBe('000001.SZ')
    expect(getAStockSuffix('831445.BJ')).toBe('831445.BJ')
  })

  it('无法识别的代码段保底 .SH', () => {
    expect(getAStockSuffix('123456')).toBe('123456.SH')
    expect(getAStockSuffix('999999')).toBe('999999.SH')
  })
})
