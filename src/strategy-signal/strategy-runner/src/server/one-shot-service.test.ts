import { describe, it, expect, vi, beforeEach } from 'vitest'
import { runOneShot } from './one-shot-service'
import type { OneShotRequest } from '../core/types'
import type { Candle } from '@hon/edgeloop-types'
import { indicatorRegistry, registerIndicator } from '../indicators/registry'
import { ruleRegistry, registerRule } from '../rules/registry'
import { rsiIndicator } from '../indicators/ta/rsi'
import { rsiOversoldRule } from '../rules/builtin/rsi-oversold'

function mc(close: number): Candle {
  return { open: close, high: close, low: close, close, volume: 1000, timestamp: 0, interval: '1h' as any } as Candle
}

describe('One-shot Service', () => {
  beforeEach(() => {
    indicatorRegistry.clear()
    ruleRegistry.clear()
  })

  it('扫描并返回匹配的标的', async () => {
    registerIndicator(rsiIndicator)
    registerRule(rsiOversoldRule)

    const mockStore: any = {
      query: vi.fn().mockImplementation((opts: any) => {
        if (opts.symbol === 'BTC/USDT') {
          return Promise.resolve(
            Array.from({ length: 16 }, (_, i) => ({
              payload: mc(50000 - i * 200),
            }))
          )
        }
        if (opts.symbol === 'ETH/USDT') {
          return Promise.resolve(
            Array.from({ length: 16 }, (_, i) => ({
              payload: mc(3000 + Math.random() * 5),
            }))
          )
        }
        return Promise.resolve([])
      }),
    }

    const request: OneShotRequest = {
      ruleIds: ['rsi-oversold'],
      symbols: ['BTC/USDT', 'ETH/USDT'],
      interval: '1h',
      from: Date.now() - 86400000,
      to: Date.now(),
      params: {},
    }

    const result = await runOneShot(mockStore, request)
    expect(result.matched.length).toBeGreaterThan(0)
    const btcResult = result.matched.find(m => m.symbol === 'BTC/USDT')
    expect(btcResult).toBeDefined()
  })
})
