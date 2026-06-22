import { describe, it, expect, beforeEach } from 'vitest'
import {
  strategyRegistry,
  registerStrategy,
  unregisterStrategy,
  getStrategy,
} from './registry'
import { createSymbolManager, type SymbolManager } from './symbol-manager'
import { createLifecycle, type StrategyLifecycle } from './lifecycle'
import type { Strategy } from './types'

function mockStrategy(id: string, requiredSymbols: 'single' | 'multi' = 'single'): Strategy {
  return {
    id,
    name: id,
    description: '',
    requiredSymbols,
    subscriptions: [{ type: 'candle' }],
    onEvent() { return undefined },
  }
}

describe('Strategy Registry', () => {
  beforeEach(() => {
    strategyRegistry.clear()
  })

  it('注册并查找策略', () => {
    const s = mockStrategy('test')
    registerStrategy(s)
    expect(getStrategy('test')).toBe(s)
  })

  it('重复注册抛错', () => {
    registerStrategy(mockStrategy('test'))
    expect(() => registerStrategy(mockStrategy('test'))).toThrow('already registered')
  })

  it('注销策略', () => {
    registerStrategy(mockStrategy('test'))
    unregisterStrategy('test')
    expect(getStrategy('test')).toBeUndefined()
  })
})

describe('Symbol Manager', () => {
  let sm: SymbolManager
  beforeEach(() => {
    sm = createSymbolManager()
  })

  it('attach 绑定标的', () => {
    sm.attach('test', ['BTC/USDT', 'ETH/USDT'])
    expect(sm.getSymbols('test')).toEqual(['BTC/USDT', 'ETH/USDT'])
  })

  it('updateSymbols 全量替换', () => {
    sm.attach('test', ['BTC/USDT'])
    sm.updateSymbols('test', ['ETH/USDT', 'SOL/USDT'])
    expect(sm.getSymbols('test')).toEqual(['ETH/USDT', 'SOL/USDT'])
  })
})

describe('Strategy Lifecycle', () => {
  let lc: StrategyLifecycle
  beforeEach(() => {
    lc = createLifecycle()
  })

  it('初始状态为 registered', () => {
    lc.register('test')
    expect(lc.getStatus('test')).toBe('registered')
  })

  it('registered → active（满足标的条件）', async () => {
    lc.register('test')
    await lc.activate({ strategyId: 'test', requiredSymbols: 'single', symbolCount: 2 })
    expect(lc.getStatus('test')).toBe('active')
  })

  it('标的不足时拒绝激活', async () => {
    lc.register('test')
    await expect(
      lc.activate({ strategyId: 'test', requiredSymbols: 'multi', symbolCount: 0 }),
    ).rejects.toThrow('requires at least 1 symbol')
  })

  it('active → paused → active → stopped', async () => {
    lc.register('test')
    await lc.activate({ strategyId: 'test', requiredSymbols: 'single', symbolCount: 1 })
    await lc.pause('test')
    expect(lc.getStatus('test')).toBe('paused')
    await lc.resume('test')
    expect(lc.getStatus('test')).toBe('active')
    await lc.stop('test')
    expect(lc.getStatus('test')).toBe('stopped')
  })

  it('连续错误超限后自动 stop', async () => {
    lc.register('test')
    await lc.activate({ strategyId: 'test', requiredSymbols: 'single', symbolCount: 1 })
    lc.recordError('test')
    lc.recordError('test')
    lc.recordError('test')
    expect(lc.getStatus('test')).toBe('stopped')
  })
})
