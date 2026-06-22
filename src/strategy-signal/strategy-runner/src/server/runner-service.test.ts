import { describe, it, expect, beforeEach } from 'vitest'
import { RunnerService } from './runner-service'
import type { Strategy, CandleEvent, StrategyContext, Instruction } from '../core/types'
import type { Candle } from '@hon/edgeloop-types'
import { createLifecycle } from '../core/lifecycle'
import { createSymbolManager } from '../core/symbol-manager'
import { createEventBus } from '../core/event-bus'
import { createOutputEmitter } from '../output/emitter'
import { strategyRegistry } from '../core/registry'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, interval: '1h' as any }
}

describe('RunnerService (Continuous)', () => {
  let runner: RunnerService
  let outputs: any[]

  const testStrategy: Strategy = {
    id: 'test-strategy',
    name: 'Test',
    description: 'Test strategy',
    requiredSymbols: 'single',
    subscriptions: [{ type: 'candle', historyDepth: 10 }],
    onEvent(event: CandleEvent, ctx: StrategyContext) {
      if (event.type !== 'candle') return
      const inst: Instruction = {
        type: 'BUY',
        symbol: event.symbol,
        qty: 0.01,
        reason: 'test',
        urgency: 'normal',
        idempotencyKey: `test:BUY:${event.symbol}:candle_${event.candle.open}`,
      }
      return inst
    },
  }

  beforeEach(() => {
    strategyRegistry.clear()
    outputs = []
    const emitter = createOutputEmitter()
    emitter.onOutput(o => outputs.push(o))

    runner = new RunnerService({
      lifecycle: createLifecycle(),
      symbolManager: createSymbolManager(),
      eventBus: createEventBus(),
      emitter,
    })
  })

  it('注册策略', () => {
    runner.registerStrategy(testStrategy)
    expect(runner.getStrategy('test-strategy')).toBe(testStrategy)
  })

  it('attach + activate → active', async () => {
    runner.registerStrategy(testStrategy)
    runner.attach('test-strategy', ['BTC/USDT'])
    await runner.activate('test-strategy')
    expect(runner.getStatus('test-strategy')).toBe('active')
  })

  it('标的不足时激活失败', async () => {
    runner.registerStrategy(testStrategy)
    await expect(runner.activate('test-strategy')).rejects.toThrow('symbol')
  })

  it('onEvent 产出的指令进入输出', async () => {
    runner.registerStrategy(testStrategy)
    runner.attach('test-strategy', ['BTC/USDT'])
    await runner.activate('test-strategy')
    runner._processEvent('test-strategy', {
      type: 'candle',
      symbol: 'BTC/USDT',
      interval: '1h',
      candle: mc(50000),
      history: Array.from({ length: 10 }, () => mc(50000)),
    })
    expect(outputs.length).toBeGreaterThan(0)
    expect(outputs[0].instructions.length).toBeGreaterThan(0)
  })
})
