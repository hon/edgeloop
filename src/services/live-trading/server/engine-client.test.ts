import { describe, it, expect, vi } from 'vitest'

// engine-client.ts 导入 telemetry，在单元测试中 mock 掉
vi.mock('@hon/edgeloop/telemetry', () => ({
  createGrpcClientInterceptor: () => ({
    injectMetadata: () => ({ 'x-trace-id': 'mock-trace', traceparent: '00-mock-01' }),
  }),
}))

import { toSnake, fromSnake } from './engine-client'

describe('toSnake()', () => {
  it('converts camelCase to snake_case', () => {
    expect(toSnake('clientOrderId')).toBe('client_order_id')
  })

  it('handles single word', () => {
    expect(toSnake('exchange')).toBe('exchange')
  })

  it('handles consecutive capitals at start', () => {
    expect(toSnake('APIKey')).toBe('_a_p_i_key')
  })

  it('handles empty string', () => {
    expect(toSnake('')).toBe('')
  })
})

describe('fromSnake()', () => {
  it('converts snake_case object to camelCase', () => {
    const input = { client_order_id: 'abc', exchange_order_id: 'def' }
    const result = fromSnake<Record<string, string>>(input)
    expect(result).toEqual({ clientOrderId: 'abc', exchangeOrderId: 'def' })
  })

  it('preserves non-snake keys', () => {
    const input = { symbol: 'BTC', quantity: '100' }
    const result = fromSnake<Record<string, string>>(input)
    expect(result).toEqual({ symbol: 'BTC', quantity: '100' })
  })

  it('handles empty object', () => {
    const result = fromSnake<Record<string, unknown>>({})
    expect(result).toEqual({})
  })

  it('converts OrderReply proto response', () => {
    const input = {
      order_id: 'ord-1',
      client_order_id: 'uuid',
      exchange_order_id: 'ex-1',
      status: 4,
      filled_qty: '100',
      avg_price: '50000',
      created_at: 1000,
    }
    const result = fromSnake<Record<string, unknown>>(input)
    expect(result).toEqual({
      orderId: 'ord-1',
      clientOrderId: 'uuid',
      exchangeOrderId: 'ex-1',
      status: 4,
      filledQty: '100',
      avgPrice: '50000',
      createdAt: 1000,
    })
  })
})
