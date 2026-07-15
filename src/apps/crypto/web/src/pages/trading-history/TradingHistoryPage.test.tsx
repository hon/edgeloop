import { describe, it, expect } from 'vitest'
import { actionLabel } from './TradingHistoryPage'

describe('actionLabel()', () => {
  it('买入开多: side=buy, posSide=long', () => {
    expect(actionLabel('buy', 'long')).toBe('买入开多')
  })

  it('卖出平多: side=sell, posSide=long', () => {
    expect(actionLabel('sell', 'long')).toBe('卖出平多')
  })

  it('卖出开空: side=sell, posSide=short', () => {
    expect(actionLabel('sell', 'short')).toBe('卖出开空')
  })

  it('买入平空: side=buy, posSide=short', () => {
    expect(actionLabel('buy', 'short')).toBe('买入平空')
  })

  it('net 模式或无 posSide 时退化为原始方向: buy', () => {
    expect(actionLabel('buy', '')).toBe('买入')
  })

  it('net 模式或无 posSide 时退化为原始方向: sell', () => {
    expect(actionLabel('sell', '')).toBe('卖出')
  })

  it('net 模式: buy + net', () => {
    expect(actionLabel('buy', 'net')).toBe('买入')
  })

  it('net 模式: sell + net', () => {
    expect(actionLabel('sell', 'net')).toBe('卖出')
  })
})
