import { describe, it, expect, vi } from 'vitest'
import { RoundTripSettler } from '../round-trip-settler'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySql = any

function makeFill(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    instrument_id: 'inst-1', pos_side: 'long', side: 'buy',
    order_id: 'o1', fill_qty: '1', fill_px: '100',
    fill_time: new Date('2026-07-16T10:00:00Z'), pnl: null, fee: '0.1', ...over,
  }
}

/** 构造 mock sql：按 settler 的查询模式分流返回 */
function makeSql(fills: unknown[], opts: {
  existingRoundTrips?: unknown[]
  onInsert?: (values: unknown[]) => void
} = {}): AnySql {
  return async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join('?')
    if (q.includes('FROM trade_fills')) return fills as AnySql
    if (q.includes('FROM round_trips')) return (opts.existingRoundTrips ?? []) as AnySql
    if (q.includes('INSERT INTO round_trips')) {
      opts.onInsert?.(values)
      return [] as AnySql
    }
    return [] as AnySql
  }
}

describe('RoundTripSettler 聚合', () => {
  it('开仓→加仓→平仓 生成 closed', async () => {
    const fills = [
      makeFill(),
      makeFill({ order_id: 'o2', fill_qty: '1' }),
      makeFill({ side: 'sell', order_id: 'o3', fill_qty: '2', pnl: '50', fill_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const onInsert = vi.fn()
    const sql = makeSql(fills, { onInsert })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(1)
    expect(onInsert).toHaveBeenCalledOnce()
  })

  it('部分平仓不结算（net > 0）', async () => {
    const fills = [
      makeFill({ fill_qty: '2' }),
      makeFill({ side: 'sell', order_id: 'o2', fill_qty: '1', fill_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    const sql = makeSql(fills)
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(0)
  })

  it('净持仓 >0 无平仓 不结算', async () => {
    const fills = [makeFill({ fill_qty: '1' })]
    const sql = makeSql(fills)
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(0)
  })

  it('已结算组合幂等跳过', async () => {
    const fills = [
      makeFill(),
      makeFill({ side: 'sell', order_id: 'o2', fill_qty: '1', fill_time: new Date('2026-07-16T12:00:00Z') }),
    ]
    // 模拟 DB 已存在同 (instrument_id, side, exit_time) 记录
    const sql = makeSql(fills, {
      existingRoundTrips: [{ id: 'rt-1' }],
    })
    const s = new RoundTripSettler(sql, 999999)
    const n = await s.runOnce()
    expect(n).toBe(0)
  })
})
