import { describe, it, expect, beforeEach } from 'vitest'
import { createStrategyContext, createRuleContext } from './context'
import { createEventBus } from './event-bus'
import type { StrategyContext } from './types'
import { indicatorRegistry, registerIndicator } from '../indicators/registry'
import type { Indicator } from '../indicators/types'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

describe('StrategyContext', () => {
  let ctx: StrategyContext

  beforeEach(() => {
    indicatorRegistry.clear()
    const mockInd: Indicator = {
      id: 'test-ind',
      name: 'Test',
      description: '',
      compute: (candles) => ({
        indicatorId: 'test-ind',
        values: candles.map(c => c.close),
        latest: candles[candles.length - 1]?.close ?? NaN,
      }),
    }
    registerIndicator(mockInd)

    ctx = createStrategyContext({
      strategyId: 'test-strat',
      symbol: 'BTC/USDT',
    })
  })

  it('getState / setState 持久化状态', () => {
    expect(ctx.getState()).toBeUndefined()
    ctx.setState({ lastPrice: 50000 })
    expect(ctx.getState()).toEqual({ lastPrice: 50000 })
  })

  it('compute() 调 indicator 返回结果', () => {
    const candles = [mc(100), mc(110), mc(120)]
    const result = ctx.compute('test-ind', candles, {})
    expect(result.latest).toBe(120)
    expect(result.values).toEqual([100, 110, 120])
  })

  it('symbol 正确', () => {
    expect(ctx.symbol).toBe('BTC/USDT')
  })

  it('strategyId 正确', () => {
    expect(ctx.strategyId).toBe('test-strat')
  })
})

describe('RuleContext', () => {
  beforeEach(() => {
    indicatorRegistry.clear()
    const mockInd: Indicator = {
      id: 'mock',
      name: 'Mock',
      description: '',
      compute: () => ({ indicatorId: 'mock', values: [42], latest: 42 }),
    }
    registerIndicator(mockInd)
  })

  it('compute() 调 indicator', () => {
    const rctx = createRuleContext()
    const result = rctx.compute('mock', [], {})
    expect(result.latest).toBe(42)
  })
})

describe('EventBus', () => {
  it('按 symbol 过滤 candle 事件', () => {
    const bus = createEventBus()
    bus.subscribe('s1', [{ type: 'candle' }], ['BTC/USDT'])
    bus.subscribe('s2', [{ type: 'candle' }], ['ETH/USDT'])

    const result = bus.dispatch({
      type: 'candle',
      symbol: 'BTC/USDT',
      interval: '1h',
      candle: mc(50000),
      history: [],
    })

    expect(result).toContain('s1')
    expect(result).not.toContain('s2')
  })

  it('按 interval 过滤', () => {
    const bus = createEventBus()
    bus.subscribe('s1', [{ type: 'candle', interval: '1h' }], ['BTC/USDT'])

    const result = bus.dispatch({
      type: 'candle',
      symbol: 'BTC/USDT',
      interval: '5m',
      candle: mc(50000),
      history: [],
    })

    expect(result).toHaveLength(0)
  })
})
