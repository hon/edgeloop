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

/**
 * 构造 mock sql：按 settler 的查询模式分流返回。
 * 真实实现里主查询会 LEFT JOIN trade_fills 取 SUM(fill_qty) 作为权威成交量，
 * 这里由 `fills` 映射模拟该 JOIN 修正：每个 order_id 的 fill_sz 被替换为对应成交之和。
 */
function makeSql(orders: unknown[], opts: {
  existingRoundTrips?: unknown[]
  fillDetails?: unknown[]
  // order_id → 该订单在 trade_fills 中的成交明细（模拟拆单）
  fills?: Record<string, number[]>
  onInsert?: (values: unknown[]) => void
} = {}): AnySql {
  return async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join('?')
    // 主聚合查询：含 LEFT JOIN + GROUP BY order_id 子查询 → 模拟 trade_fills 修正
    if (q.includes('FROM trade_orders') && q.includes('GROUP BY order_id')) {
      const corrected = (orders as Record<string, unknown>[]).map((o) => {
        const oid = String(o.order_id)
        const real = opts.fills?.[oid]
        const fillSz = real ? real.reduce((s, x) => s + x, 0) : Number(o.fill_sz)
        return { ...o, fill_sz: String(fillSz) }
      })
      return corrected as AnySql
    }
    // 已结算幂等检查：读 round_trips
    if (q.includes('FROM round_trips')) return (opts.existingRoundTrips ?? []) as AnySql
    // 复盘细节关联：读 trade_fills（带 fill_time 区间过滤）
    if (q.includes('FROM trade_fills') && q.includes('fill_time')) return (opts.fillDetails ?? []) as AnySql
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

  it('同一标的多次开平 按归零边界切分多个 RoundTrip', async () => {
    // 第一回合：buy1 → sell1（归零）；第二回合：buy1 → sell1（归零）
    const orders = [
      makeOrder({ order_id: 'o1', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', pnl: '10', c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
      makeOrder({ order_id: 'o3', c_time: new Date('2026-07-16T12:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o4', fill_sz: '1', pnl: '20', c_time: new Date('2026-07-16T13:00:00Z'), u_time: new Date('2026-07-16T13:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(2)
    expect(onInsert).toHaveBeenCalledTimes(2)
  })

  it('加仓后全平 + 再开仓全平 切分两个 RoundTrip', async () => {
    // 回合1：buy1, buy1, sell2（归零）；回合2：buy1, sell1（归零）
    const orders = [
      makeOrder({ order_id: 'o1', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ order_id: 'o2', fill_sz: '1', c_time: new Date('2026-07-16T10:30:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o3', fill_sz: '2', pnl: '30', c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
      makeOrder({ order_id: 'o4', c_time: new Date('2026-07-16T12:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o5', fill_sz: '1', pnl: '40', c_time: new Date('2026-07-16T13:00:00Z'), u_time: new Date('2026-07-16T13:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(2)
  })

  it('净持仓未归零（仍持仓）不结算', async () => {
    // buy1, sell1（归零，RT#1）, buy2（开仓未平）→ 只结算 1 条
    const orders = [
      makeOrder({ order_id: 'o1', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', pnl: '5', c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
      makeOrder({ order_id: 'o3', fill_sz: '2', c_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(1)
  })

  it('浮点累加误差下仍能正确识别归零边界', async () => {
    // 模拟真实 OKX 累加误差：0.1+0.2+0.3-0.6 严格 === 0 会失败（≈4.4e-17）
    // 用近似 fill_sz 值触发浮点误差，验证容差判定切出 RoundTrip
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '0.1', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ order_id: 'o2', fill_sz: '0.2', c_time: new Date('2026-07-16T10:10:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o3', fill_sz: '0.3', pnl: '1', c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o4', fill_sz: '0.3', pnl: '1', c_time: new Date('2026-07-16T11:10:00Z'), u_time: new Date('2026-07-16T11:10:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    // 0.1+0.2 开仓，0.3+0.3 平仓 → 净 0（浮点误差下容差判定仍归零）→ 1 条
    expect(n).toBe(1)
  })

  it('真实未平持仓（净 +0.09）不误判为归零', async () => {
    // buy 0.1, sell 0.01 → 净 +0.09（远大于 EPSILON），不结算
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '0.1', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '0.01', pnl: '1', c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
    ]
    const sql = makeSql(orders)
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

  it('OKX 拆单：trade_orders.fill_sz 不全时以 trade_fills 为准归零', async () => {
    // 复现 VIRTUAL-USDT 真实 bug：sell 订单 orders.fill_sz=156，
    // 但 trade_fills 中该 order_id 有 5 笔成交合计 170。
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '170', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '156', pnl: '10',
        c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
    ]
    const onInsert = vi.fn()
    // 模拟拆单：o2 在 trade_fills 中实际成交 170（2+8+2+2+156）
    const sql = makeSql(orders, { fills: { o2: [2, 8, 2, 2, 156] }, onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    // 修正前：156 < 170 → 净 +14 → 不结算；修正后：净 0 → 切出 1 条
    expect(n).toBe(1)
    expect(onInsert).toHaveBeenCalledOnce()
  })

  it('trade_fills 无该订单明细时回落 0，不破坏累加', async () => {
    // o2 在 trade_fills 中无明细 → real_fill 回落 0 → 视为未成交，net = +1（o1 开仓）
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '1' }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '0', u_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const sql = makeSql(orders, { fills: {} }) // o2 无 fills → 回落 0
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    // net = 1 - 0 = +1（未归零）→ 不结算
    expect(n).toBe(0)
  })
})
