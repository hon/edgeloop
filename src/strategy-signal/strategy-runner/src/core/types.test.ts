import { describe, it, expect } from 'vitest'
import type { Strategy, StrategyContext, CandleEvent, Instruction, StrategyOutput } from './types'

describe('core types', () => {
  it('Strategy 接口编译通过（类型级测试）', () => {
    const s: Strategy = {
      id: 'test',
      name: 'Test',
      description: 'Test strategy',
      requiredSymbols: 'single',
      subscriptions: [{ type: 'candle', historyDepth: 50 }],
      onEvent(_event, _ctx) { return undefined },
    }
    expect(s.id).toBe('test')
    expect(s.requiredSymbols).toBe('single')
  })

  it('Instruction 幂等键格式正确', () => {
    const inst: Instruction = {
      type: 'BUY',
      symbol: 'OKX:BTC/USDT',
      qty: 0.01,
      reason: 'RSI oversold',
      urgency: 'normal',
      idempotencyKey: 'mean-revert:BUY:OKX:BTC/USDT:candle_1700000000000',
    }
    expect(inst.idempotencyKey).toContain(':BUY:')
  })

  it('StrategyOutput 元信息的 sequence 从 1 开始', () => {
    const out: StrategyOutput = {
      signals: [],
      instructions: [],
      diagnostics: [],
      metadata: {
        strategyId: 'test',
        triggerEvent: 'candle',
        symbol: 'BTC/USDT',
        evaluationDurationMs: 12,
        timestamp: Date.now(),
        traceId: 'trace-001',
        sequence: 1,
      },
    }
    expect(out.metadata.sequence).toBe(1)
  })
})
