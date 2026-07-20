import { describe, it, expect } from 'vitest'
import { actionLabel, resolveOrderDisplayTs } from './TradingHistoryPage'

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

describe('resolveOrderDisplayTs()', () => {
  it('优先 fillTime（与 OKX 平台列表成交时间一致）', () => {
    expect(resolveOrderDisplayTs({ cTime: 100, uTime: 200, fillTime: 300 })).toBe(300)
  })

  it('无 fillTime 时回退 uTime', () => {
    expect(resolveOrderDisplayTs({ cTime: 100, uTime: 200 })).toBe(200)
  })

  it('fillTime 为 0 时仍取 fillTime（0 是合法 epoch）', () => {
    expect(resolveOrderDisplayTs({ cTime: 100, uTime: 200, fillTime: 0 })).toBe(0)
  })

  it('无 fillTime/uTime 时回退 cTime', () => {
    expect(resolveOrderDisplayTs({ cTime: 100 })).toBe(100)
  })
})
