import { describe, it, expect, vi } from 'vitest'
import { RoundTripSettler } from '../round-trip-settler'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySql = any

function makeOrder(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    instrument_id: 'inst-1', pos_side: 'long', side: 'buy',
    order_id: 'o1', fill_sz: '1', avg_px: '100',
    c_time: new Date('2026-07-16T10:00:00Z'), u_time: null,
    pnl: null, fill_fee: '0.1', ...over,
  }
}

/** 构造 mock sql：按 settler 的查询模式分流返回 */
function makeSql(orders: unknown[], opts: {
  existingRoundTrips?: unknown[]
  fillDetails?: unknown[]
  onInsert?: (values: unknown[]) => void
} = {}): AnySql {
  return async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join('?')
    // 主聚合查询：读 trade_orders
    if (q.includes('FROM trade_orders')) return orders as AnySql
    // 已结算幂等检查：读 round_trips
    if (q.includes('FROM round_trips')) return (opts.existingRoundTrips ?? []) as AnySql
    // 复盘细节关联：读 trade_fills
    if (q.includes('FROM trade_fills')) return (opts.fillDetails ?? []) as AnySql
    if (q.includes('INSERT INTO round_trips')) {
      opts.onInsert?.(values)
      return [] as AnySql
    }
    return [] as AnySql
  }
}

describe('RoundTripSettler 聚合（数据源 trade_orders）', () => {
  it('开仓→加仓→平仓 生成 closed', async () => {
    const orders = [
      makeOrder(),
      makeOrder({ order_id: 'o2', fill_sz: '1' }),
      makeOrder({ side: 'sell', order_id: 'o3', fill_sz: '2', pnl: '50', u_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(1)
    expect(onInsert).toHaveBeenCalledOnce()
  })

  it('部分平仓不结算（net > 0）', async () => {
    const orders = [
      makeOrder({ fill_sz: '2' }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', u_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const sql = makeSql(orders)
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(0)
  })

  it('净持仓 >0 无平仓 不结算', async () => {
    const orders = [makeOrder({ fill_sz: '1' })]
    const sql = makeSql(orders)
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(0)
  })

  it('已结算组合幂等跳过', async () => {
    const orders = [
      makeOrder(),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', u_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const sql = makeSql(orders, { existingRoundTrips: [{ id: 'rt-1' }] })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(0)
  })

  it('插入 round_trips 含 fill_detail_ids 字段', async () => {
    const orders = [
      makeOrder(),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', u_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    // 关联查询返回两条 trade_fills 细节
    const fillDetails = [{ trade_id: 't1' }, { trade_id: 't2' }]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { fillDetails, onInsert })
    const s = new RoundTripSettler(sql, 999999)
    await s.runOnce()
    // 插入 values 末尾应含 fill_detail_ids 数组
    const inserted = onInsert.mock.calls[0][0] as unknown[]
    expect(inserted).toContainEqual(['t1', 't2'])
  })

  it('无 trade_fills 细节时 fill_detail_ids 为空数组', async () => {
    const orders = [
      makeOrder(),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', u_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const onInsert = vi.fn()
    // fillDetails 为空 → 历史超窗口场景
    const sql = makeSql(orders, { fillDetails: [], onInsert })
    const s = new RoundTripSettler(sql, 999999)
    await s.runOnce()
    const inserted = onInsert.mock.calls[0][0] as unknown[]
    expect(inserted).toContainEqual([])
  })
})
