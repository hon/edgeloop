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

  it('converts OrderHistoryInfo with posSide', () => {
    const input = {
      inst_id: 'BTC-USDT-SWAP',
      order_id: 'ord-001',
      side: 'buy',
      pos_side: 'long',
      order_type: 'market',
      sz: '0.2',
      fill_sz: '0.1',
      avg_px: '50000',
      state: 'filled',
      c_time: 1700000000000,
      u_time: 1700000100000,
      pnl: '0',
      fill_fee: '-0.05',
      fill_fee_ccy: 'USDT',
    }
    const result = fromSnake<Record<string, unknown>>(input)
    expect(result).toEqual({
      instId: 'BTC-USDT-SWAP',
      orderId: 'ord-001',
      side: 'buy',
      posSide: 'long',
      orderType: 'market',
      sz: '0.2',
      fillSz: '0.1',
      avgPx: '50000',
      state: 'filled',
      cTime: 1700000000000,
      uTime: 1700000100000,
      pnl: '0',
      fillFee: '-0.05',
      fillFeeCcy: 'USDT',
    })
  })

  it('handles nested orders array from proto response (shallow conversion)', () => {
    const input = {
      orders: [
        { inst_id: 'BTC-USDT-SWAP', order_id: 'o1', side: 'buy', pos_side: 'long', fill_fee: '-0.05', fill_fee_ccy: 'USDT' },
      ],
    }
    const result = fromSnake<{ orders: Record<string, unknown>[] }>(input)
    expect(result.orders).toHaveLength(1)
    // fromSnake 仅转换顶层 key, 嵌套对象保持原样
    expect((result.orders[0] as Record<string, unknown>).pos_side).toBe('long')
    expect((result.orders[0] as Record<string, unknown>).fill_fee).toBe('-0.05')
  })
})
