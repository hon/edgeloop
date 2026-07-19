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

  it('trade_fills 无明细时回落 trade_orders.fill_sz（非 0），不丢旧单', async () => {
    // o2 在 trade_fills 中无匹配 → 回落 trade_orders.fill_sz（此处 0） → net = +1（o1 开仓）
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '1' }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '0', u_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const sql = makeSql(orders, { fills: {} }) // o2 无 fills → 回落原 fill_sz
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    // net = 1 - 0 = +1（未归零）→ 不结算
    expect(n).toBe(0)
  })

  it('trade_fills 窗口外旧单：回落 fill_sz 后净持仓仍归零并结算', async () => {
    // 复现清表重算丢数据 regression：OKX 窗口外的旧单 trade_fills 无匹配，
    // 必须回落 trade_orders.fill_sz（此处 1），否则整组丢失。
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '1', avg_px: '100',
        c_time: new Date('2026-06-22T10:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', pnl: '3', avg_px: '103',
        c_time: new Date('2026-06-22T11:00:00Z'), u_time: new Date('2026-06-22T11:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { fills: {}, onInsert }) // 无 fills 匹配
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    // 回落 fill_sz=1 → net=0 归零 → 切出 1 条（不再因回落 0 而丢失）
    expect(n).toBe(1)
    expect(onInsert).toHaveBeenCalledOnce()
  })

  it('short 组方向：sell 开空 + buy 平空，entry/exit/pnl 取反', async () => {
    // 复现 BTC/SOL/PUMP short RoundTrip 的 pnl=0 + 时间颠倒 bug
    // pos_side=short：sell 开仓(entry)、buy 平仓(exit) 且 pnl 在平仓单(buy)上
    const orders = [
      makeOrder({ pos_side: 'short', side: 'sell', order_id: 'o1', fill_sz: '1', avg_px: '100',
        c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ pos_side: 'short', side: 'buy', order_id: 'o2', fill_sz: '1', avg_px: '105', pnl: '-5',
        c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(1)
    // 断言插入的 (entry_time, exit_time, net_pnl) 顺序正确：
    // values = [trader, inst, side, entry_ids, exit_ids, entry_time, exit_time, net_pnl, status, fills]
    const vals = onInsert.mock.calls[0][0] as unknown[]
    const entryTime = vals[5] as Date
    const exitTime = vals[6] as Date
    const netPnl = vals[7] as number
    // entry 取自 sell(o1 @10:00)，exit 取自 buy(o2 @11:00) → entry < exit（修复前颠倒）
    expect(entryTime.getTime()).toBeLessThan(exitTime.getTime())
    // pnl 取平仓单(buy)的 -5，而非回退公式（closeNotional-openNotional-fee = 105-100-0.1 = 4.9）
    expect(netPnl).toBe(-5)
  })

  it('long 组方向回归：buy 开仓 + sell 平仓行为不变', async () => {
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '1', avg_px: '100', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', avg_px: '105', pnl: '5',
        c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(1)
    const vals = onInsert.mock.calls[0][0] as unknown[]
    const entryTime = vals[5] as Date
    const exitTime = vals[6] as Date
    expect(entryTime.getTime()).toBeLessThan(exitTime.getTime())
    expect(vals[7]).toBe(5) // pnl 取 sell 平仓单
  })

  it('交错开平仓（开181→开170→平170→平181）拆为 2 笔独立 RoundTrip', async () => {
    // 复现用户 OKX 真实数据 VIRTUAL-USDT 7/18：两笔独立平仓（exit 16:05 与 21:41）
    // 旧算法单一净值游标会把两笔合并为 1 笔并丢弃 16:05 那笔。
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '181', c_time: new Date('2026-07-17T14:37:00Z') }),
      makeOrder({ order_id: 'o2', fill_sz: '170', c_time: new Date('2026-07-17T16:04:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o3', fill_sz: '170', pnl: '-0.28',
        c_time: new Date('2026-07-17T16:05:00Z'), u_time: new Date('2026-07-17T16:05:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o4', fill_sz: '181', pnl: '-1.22',
        c_time: new Date('2026-07-17T21:41:00Z'), u_time: new Date('2026-07-17T21:41:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(2)
    // 两笔 RT 的 exit_time 应分别等于两次平仓的 u_time（16:05 与 21:41），不合并
    const exitTimes = onInsert.mock.calls.map((c) => (c[0] as unknown[])[6] as Date)
      .map((d) => d.getTime()).sort()
    expect(exitTimes).toContain(new Date('2026-07-17T16:05:00Z').getTime())
    expect(exitTimes).toContain(new Date('2026-07-17T21:41:00Z').getTime())
  })

  it('平仓单 u_time 为 NULL 时 exit_time 回落 c_time，入库非 NULL', async () => {
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '1', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', pnl: '5',
        c_time: new Date('2026-07-16T11:00:00Z'), u_time: null }), // u_time NULL
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(1)
    const vals = onInsert.mock.calls[0][0] as unknown[]
    const exitTime = vals[6] as Date
    expect(exitTime).toBeInstanceOf(Date)
    expect(exitTime.getTime()).toBe(new Date('2026-07-16T11:00:00Z').getTime())
  })

  it('整组 trade_fills 缺失但 fill_sz 相等（如 BTC 0.5/0.5）以 1e-9 容差归零结算', async () => {
    // 复现 BTC 7/16：旧算法因浮点残差（0.09 量级，实际为 double 累加误差）阻断结算
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '0.5', avg_px: '64610', pos_side: 'short', side: 'sell',
        c_time: new Date('2026-07-16T14:57:00Z') }),
      makeOrder({ order_id: 'o2', fill_sz: '0.5', avg_px: '64820.1', pos_side: 'short', side: 'buy',
        pnl: '-1.28', c_time: new Date('2026-07-16T15:26:00Z'), u_time: new Date('2026-07-16T15:26:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { fills: {}, onInsert }) // 无 fills 匹配 → 回落 fill_sz
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(1)
    const vals = onInsert.mock.calls[0][0] as unknown[]
    // short：entry 取自 sell(o1 @14:57)，exit 取自 buy(o2 @15:26)
    expect((vals[5] as Date).getTime()).toBeLessThan((vals[6] as Date).getTime())
    expect(vals[7]).toBe(-1.28) // pnl 取平仓单 buy
  })

  it('BNB 类 fill_sz 偏小但有 trade_fills 时仍正确归零并结算', async () => {
    // 复现 BNB 7/13：orders.fill_sz 显示 94/125（拆单不全），实际 trade_fills 合计 125/125
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '125', avg_px: '568.7', pos_side: 'short', side: 'sell',
        c_time: new Date('2026-07-13T12:46:00Z') }),
      makeOrder({ order_id: 'o2', fill_sz: '94', avg_px: '566.1', pos_side: 'short', side: 'buy',
        pnl: '2.75', c_time: new Date('2026-07-13T13:51:00Z'), u_time: new Date('2026-07-13T13:51:00Z') }),
    ]
    const onInsert = vi.fn()
    // 模拟拆单：o1 实际 125（fill_sz 已对），o2 实际 125（fill_sz 94 偏小 → 以 fills 为准）
    const sql = makeSql(orders, { fills: { o2: [94, 31] }, onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(1)
    const vals = onInsert.mock.calls[0][0] as unknown[]
    expect((vals[5] as Date).getTime()).toBeLessThan((vals[6] as Date).getTime())
  })

  it('同一组数据重跑不产生重复 RoundTrip（幂等）', async () => {
    const orders = [
      makeOrder({ order_id: 'o1', fill_sz: '1', c_time: new Date('2026-07-16T10:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o2', fill_sz: '1', pnl: '5',
        c_time: new Date('2026-07-16T11:00:00Z'), u_time: new Date('2026-07-16T11:00:00Z') }),
      makeOrder({ order_id: 'o3', fill_sz: '1', c_time: new Date('2026-07-16T12:00:00Z') }),
      makeOrder({ side: 'sell', order_id: 'o4', fill_sz: '1', pnl: '6',
        c_time: new Date('2026-07-16T13:00:00Z'), u_time: new Date('2026-07-16T13:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(orders, { existingRoundTrips: [{ id: 'rt-1' }, { id: 'rt-2' }], onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(0) // 两笔 RT 已存在（按 exit_time 去重），不重复插入
    expect(onInsert).not.toHaveBeenCalled()
  })
})
