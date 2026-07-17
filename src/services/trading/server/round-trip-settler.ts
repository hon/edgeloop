/**
 * RoundTrip 结算器 — trading 聚合进程内后台任务（Phase A）。
 *
 * 首版采用定时轮询 `trade_fills` 做差量聚合（与 sync:fills 同频），不依赖事件发布点。
 * 聚合规则：某 `instrument_id + pos_side` 净持仓从 >0 归零 → 结算一条 closed round_trip。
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

const DEFAULT_INTERVAL_MS = 60 * 60 * 1000 // 1 小时，与 sync:fills 同频

interface FillRow {
  instrument_id: string
  pos_side: string
  side: string // buy / sell
  order_id: string
  fill_qty: string
  fill_px: string
  fill_time: Date
  pnl: string | null
  fee: string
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
   * 单次差量聚合：扫描所有净持仓已归零的 (instrument_id, pos_side) 组合并结算。
   *
   * @returns 本次新结算的 round_trip 数量
   */
  async runOnce(): Promise<number> {
    const fills = await this.sql<FillRow[]>`
      SELECT instrument_id, pos_side, side, order_id, fill_qty, fill_px, fill_time, pnl, fee
      FROM trade_fills
      ORDER BY instrument_id, pos_side, fill_time ASC
    `

    // 按 (instrument_id, pos_side) 分组
    const groups = new Map<string, FillRow[]>()
    for (const f of fills) {
      const key = `${f.instrument_id}|${f.pos_side}`
      const arr = groups.get(key) ?? []
      arr.push(f)
      groups.set(key, arr)
    }

    let settled = 0
    for (const [key, rows] of groups) {
      const [instrumentId, posSide] = key.split('|')

      // 净持仓（buy 加、sell 减）
      let net = 0
      for (const r of rows) {
        const qty = Number(r.fill_qty)
        if (Number.isNaN(qty)) continue
        net += r.side === 'buy' ? qty : -qty
      }
      // 净持仓 >0（部分平仓 / 仅开仓）不结算
      if (net > 0) continue
      // 需出现过开仓（buy）才算完整交易
      if (!rows.some((r) => r.side === 'buy')) continue

      const entryTime = rows[0].fill_time
      const exitTime = rows[rows.length - 1].fill_time

      // 幂等：同 (instrument_id, side, exit_time) 已结算则跳过
      const existing = await this.sql`
        SELECT id FROM round_trips
        WHERE instrument_id = ${instrumentId} AND side = ${posSide} AND exit_time = ${exitTime}
        LIMIT 1
      `
      if (existing.length > 0) continue

      const entryOrderIds = rows.filter((r) => r.side === 'buy').map((r) => r.order_id)
      const exitOrderIds = rows.filter((r) => r.side === 'sell').map((r) => r.order_id)

      // net_pnl：优先 pnl 之和（OKX 平仓有值），否则回退 卖出额 - 买入额 - 手续费
      const closedFills = rows.filter((r) => r.side === 'sell' && r.pnl != null && r.pnl !== '')
      let netPnl: number | null = null
      if (closedFills.length > 0) {
        netPnl = closedFills.reduce((s, r) => s + Number(r.pnl), 0)
      } else {
        const buyNotional = rows.filter((r) => r.side === 'buy')
          .reduce((s, r) => s + Number(r.fill_qty) * Number(r.fill_px), 0)
        const sellNotional = rows.filter((r) => r.side === 'sell')
          .reduce((s, r) => s + Number(r.fill_qty) * Number(r.fill_px), 0)
        const fees = rows.reduce((s, r) => s + Number(r.fee ?? 0), 0)
        netPnl = sellNotional - buyNotional - fees
      }

      await this.sql`
        INSERT INTO round_trips
          (trader_id, instrument_id, side, entry_order_ids, exit_order_ids,
           entry_time, exit_time, net_pnl, status)
        VALUES
          (${process.env.DEFAULT_USER_ID}, ${instrumentId}, ${posSide},
           ${entryOrderIds}, ${exitOrderIds},
           ${entryTime}::timestamptz, ${exitTime}::timestamptz,
           ${netPnl}, 'closed')
      `
      settled++
    }
    if (settled > 0) console.log(`[settler] settled ${settled} round_trip(s)`)
    return settled
  }
}
