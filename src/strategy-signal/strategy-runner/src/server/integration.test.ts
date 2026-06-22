import { describe, it, expect, beforeEach } from 'vitest'
import { RunnerService } from './runner-service'
import { createLifecycle } from '../core/lifecycle'
import { createSymbolManager } from '../core/symbol-manager'
import { createEventBus } from '../core/event-bus'
import { createOutputEmitter } from '../output/emitter'
import { registerBuiltinIndicators } from '../indicators'
import { registerBuiltinRules } from '../rules'
import { strategyRegistry } from '../core/registry'
import { indicatorRegistry } from '../indicators/registry'
import { ruleRegistry } from '../rules/registry'
import type { Strategy, StrategyContext, CandleEvent, Instruction } from '../core/types'
import type { Candle } from '@hon/edgeloop-types'

function mc(close: number): Candle {
  return { open: close, high: close + 1, low: close - 1, close, volume: 1000, interval: '1h' as any } as Candle
}

describe('Integration: Mean Revert Strategy', () => {
  beforeEach(() => {
    strategyRegistry.clear()
    indicatorRegistry.clear()
    ruleRegistry.clear()
    registerBuiltinIndicators()
    registerBuiltinRules()
  })

  it('完整生命周期：注册→绑定标的→激活→事件推送→输出指令', async () => {
    const lifecycle = createLifecycle()
    const symbolManager = createSymbolManager()
    const eventBus = createEventBus()
    const emitter = createOutputEmitter()

    const outputs: any[] = []
    emitter.onOutput(o => outputs.push(o))

    const runner = new RunnerService({ lifecycle, symbolManager, eventBus, emitter })

    const meanRevertStrategy: Strategy = {
      id: 'mean-revert-rsi',
      name: 'RSI 均值回归',
      description: 'RSI < 30 买入',
      requiredSymbols: 'single',
      subscriptions: [{ type: 'candle', historyDepth: 30 }],

      onEvent(event: CandleEvent, ctx: StrategyContext) {
        if (event.type !== 'candle') return
        const allCandles = [...event.history, event.candle]
        const judgement = ctx.evaluateRule('rsi-oversold', allCandles, { period: 14, threshold: 30 })

        if (judgement) {
          const inst: Instruction = {
            type: 'BUY',
            symbol: event.symbol,
            qty: 0.01,
            reason: judgement.evidence,
            urgency: 'normal',
            idempotencyKey: `mean-revert:BUY:${event.symbol}:${event.candle.close}`,
          }
          return inst
        }
        return undefined
      },
    }

    runner.registerStrategy(meanRevertStrategy)
    runner.attach('mean-revert-rsi', ['OKX:BTC-USDT-SWAP'])

    await expect(runner.activate('mean-revert-rsi')).resolves.not.toThrow()
    expect(runner.getStatus('mean-revert-rsi')).toBe('active')

    // 模拟连续下跌 K 线 → RSI 超卖触发
    const candles = Array.from({ length: 16 }, (_, i) => mc(50000 - i * 200))
    const event: CandleEvent = {
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      interval: '1h',
      candle: candles[15],
      history: candles.slice(0, 14),
    }

    runner._processEvent('mean-revert-rsi', event)

    expect(outputs.length).toBeGreaterThan(0)
    const lastOutput = outputs[outputs.length - 1]
    expect(lastOutput.instructions.length).toBeGreaterThan(0)
    expect(lastOutput.instructions[0].type).toBe('BUY')
    expect(lastOutput.metadata.strategyId).toBe('mean-revert-rsi')
  })
})
