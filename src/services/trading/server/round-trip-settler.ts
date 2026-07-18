/**
 * RoundTrip 结算器 — trading 聚合进程内后台任务（Phase A）。
 *
 * 主数据源为 `trade_orders`（OKX `/trade/orders-history`，无 2~3 天窗口限制），
 * 替代首版的 `trade_fills`（OKX `/trade/fills` 硬限 2~3 天，导致历史 RoundTrip 缺失）。
 * 聚合规则：某 `instrument_id + pos_side` 净持仓从 >0 归零 → 结算一条 closed round_trip。
 *
 * `trade_fills` 仅作复盘细节：聚合后按 (instrument_id, pos_side) + 时间区间关联
 * `trade_fills.trade_id` 写入 `round_trips.fill_detail_ids`，不参与净持仓计算。
 *
 * ponytail: 首版不处理同一标的多次开平交叉（net position 归零切一刀）。
 *
 * @example
 * ```ts
 * import { RoundTripSettler } from './round-trip-settler'
 * const settler = new RoundTripSettler(sql)
 * const stop = settler.start() // 默认每小时；stop() 停止
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SqlClient = any

const DEFAULT_INTERVAL_MS = 60 * 60 * 1000 // 1 小时，与 sync:orders 同频

interface OrderRow {
  instrument_id: string
  pos_side: string
  side: string // buy / sell
  order_id: string
  fill_sz: string
  avg_px: string
  c_time: Date // 订单创建时间（开仓时间参考）
  u_time: Date | null // 订单最后更新时间（平仓时间参考）
  pnl: string | null // 仅平仓单有值，开仓单为 null
  fill_fee: string
}

export class RoundTripSettler {
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(
    private readonly sql: SqlClient,
    private readonly intervalMs: number = DEFAULT_INTERVAL_MS,
  ) {}

  /** 启动定时轮询；返回 stop 函数 */
  start(): () => void {
    // 立即跑一次，避免首启空等
    void this.runOnce().catch((e) => console.error('[settler] runOnce error:', e))
    this.timer = setInterval(() => {
      void this.runOnce().catch((e) => console.error('[settler] poll error:', e))
    }, this.intervalMs)
    return () => this.stop()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /**
   * 单次差量聚合：扫描 `trade_orders` 中所有净持仓已归零的 (instrument_id, pos_side)
   * 组合并结算，随后关联 `trade_fills` 细节写入 `fill_detail_ids`。
   *
   * @returns 本次新结算的 round_trip 数量
   */
  async runOnce(): Promise<number> {
    const orders = await this.sql<OrderRow[]>`
      SELECT instrument_id, pos_side, side, order_id, fill_sz, avg_px, c_time, u_time, pnl, fill_fee
      FROM trade_orders
      WHERE fill_sz > 0
      ORDER BY instrument_id, pos_side, c_time ASC
    `

    // 按 (instrument_id, pos_side) 分组
    const groups = new Map<string, OrderRow[]>()
    for (const o of orders) {
      const key = `${o.instrument_id}|${o.pos_side}`
      const arr = groups.get(key) ?? []
      arr.push(o)
      groups.set(key, arr)
    }

    let settled = 0
    for (const [key, rows] of groups) {
      const [instrumentId, posSide] = key.split('|')

      // 净持仓（buy 加、sell 减）
      let net = 0
      for (const r of rows) {
        const qty = Number(r.fill_sz)
        if (Number.isNaN(qty)) continue
        net += r.side === 'buy' ? qty : -qty
      }
      // 净持仓 >0（部分平仓 / 仅开仓）不结算
      if (net > 0) continue
      // 需出现过开仓（buy）才算完整交易
      if (!rows.some((r) => r.side === 'buy')) continue

      // entry_time：首笔开仓订单 c_time；exit_time：末笔平仓订单 u_time（稳定，不随部分成交抖动）
      const entryTime = rows[0].c_time
      const exitOrders = rows.filter((r) => r.side === 'sell')
      const exitTime = (exitOrders.length > 0 ? exitOrders[exitOrders.length - 1].u_time : rows[rows.length - 1].u_time) ?? entryTime

      // 幂等：同 (instrument_id, side, exit_time) 已结算则跳过
      const existing = await this.sql`
        SELECT id FROM round_trips
        WHERE instrument_id = ${instrumentId} AND side = ${posSide} AND exit_time = ${exitTime}
        LIMIT 1
      `
      if (existing.length > 0) continue

      const entryOrderIds = rows.filter((r) => r.side === 'buy').map((r) => r.order_id)
      const exitOrderIds = rows.filter((r) => r.side === 'sell').map((r) => r.order_id)

      // net_pnl：优先 pnl 之和（平仓单有值），否则回退 卖出额 - 买入额 - 手续费
      const closedOrders = rows.filter((r) => r.side === 'sell' && r.pnl != null && r.pnl !== '')
      let netPnl: number | null = null
      if (closedOrders.length > 0) {
        netPnl = closedOrders.reduce((s, r) => s + Number(r.pnl), 0)
      } else {
        const buyNotional = rows.filter((r) => r.side === 'buy')
          .reduce((s, r) => s + Number(r.fill_sz) * Number(r.avg_px), 0)
        const sellNotional = rows.filter((r) => r.side === 'sell')
          .reduce((s, r) => s + Number(r.fill_sz) * Number(r.avg_px), 0)
        const fees = rows.reduce((s, r) => s + Number(r.fill_fee ?? 0), 0)
        netPnl = sellNotional - buyNotional - fees
      }

      // 关联 trade_fills 细节（仅作复盘，不影响聚合）：同 (instrument_id, pos_side) 落在
      // [entry_time, exit_time] 闭区间内的 trade_id 列表。历史超 OKX fills 窗口则为空。
      const fillDetails = await this.sql<{ trade_id: string }[]>`
        SELECT trade_id FROM trade_fills
        WHERE instrument_id = ${instrumentId}
          AND pos_side = ${posSide}
          AND fill_time >= ${entryTime}::timestamptz
          AND fill_time <= ${exitTime}::timestamptz
      `
      const fillDetailIds = fillDetails.map((f: { trade_id: string }) => f.trade_id)

      await this.sql`
        INSERT INTO round_trips
          (trader_id, instrument_id, side, entry_order_ids, exit_order_ids,
           entry_time, exit_time, net_pnl, status, fill_detail_ids)
        VALUES
          (${process.env.DEFAULT_USER_ID}, ${instrumentId}, ${posSide},
           ${entryOrderIds}, ${exitOrderIds},
           ${entryTime}::timestamptz, ${exitTime}::timestamptz,
           ${netPnl}, 'closed', ${fillDetailIds})
      `
      settled++
    }
    if (settled > 0) console.log(`[settler] settled ${settled} round_trip(s)`)
    return settled
  }
}
