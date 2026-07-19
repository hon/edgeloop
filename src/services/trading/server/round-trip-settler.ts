/**
 * RoundTrip 结算器 — trading 聚合进程内后台任务（Phase A）。
 *
 * 主数据源为 `trade_orders`（OKX `/trade/orders-history`，无 2~3 天窗口限制），
 * 提供时间序、定价（`avg_px`/`pnl`/`fee`）与复盘字段；净持仓所需的**成交量**以
 * `trade_fills.fill_qty` 按 `order_id` 汇总为准（OKX 拆单时 `trade_orders.fill_sz` 汇总不全）。
 *
 * RoundTrip 定义（交易逻辑，非个人偏好）：同一 `instrument_id + pos_side`，
 * 从开仓（中间可加仓/减仓）到**持仓全部平仓归零**，构成一个完整 RoundTrip。
 *
 * 结算算法（LIFO 持仓账本）：按 `c_time` 升序扫描同组订单，维护一个未平开仓队列
 * （LIFO——后进先出，与 OKX 历史订单页「每笔平仓事件对应最近开仓」的展示口径一致）：
 * - 开仓单 push 入队；
 * - 平仓单从队尾（最近开仓）依次冲抵，直到该平仓量耗尽；
 * - 当某笔开仓被**完全**冲抵（归零），切出一个 RoundTrip：entry=该开仓 `c_time`，
 *   exit=触发闭合的平仓单 `u_time`（NULL 时回落其 `c_time`）；
 * - 一笔平仓单可跨多笔开仓冲抵，但只产出一个 RoundTrip（一次平仓事件）。
 *
 * 该模型天然支持交错开平仓（开A→开B→平B→平A 拆为独立两笔，各自 exit 时间正确），
 * 而非旧算法的单一净值游标（会把多笔合并为 1 笔、丢弃其余）。
 *
 * `trade_fills` 双重角色：(1) 按 `order_id` 汇总 `fill_qty` 作为净持仓计算的权威成交量；
 * (2) 按 (instrument_id, pos_side) + 时间区间关联 `trade_fills.trade_id` 写入
 * `round_trips.fill_detail_ids` 作复盘细节。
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

/** 归零判定容差。远小于 OKX 最小变动单位（0.001），不会把真实未平持仓（如净 +0.09）误判为归零。 */
const EPSILON = 1e-9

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

/** LIFO 开仓队列中的一笔未平开仓（剩余可冲抵量随平仓递减）。 */
interface OpenLeg {
  orderId: string
  remaining: number
  cTime: Date
  avgPx: number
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
   * 单次差量聚合：扫描 `trade_orders`，按 (instrument_id, pos_side) 分组后，
   * 用 LIFO 持仓账本把每笔平仓事件结算为一个 closed RoundTrip（支持交错开平仓），
   * 随后关联 `trade_fills` 细节写入 `fill_detail_ids`。
   *
   * @returns 本次新结算的 round_trip 数量
   */
  async runOnce(): Promise<number> {
    // ponytail: trade_orders.fill_sz 在 OKX 拆单时汇总不全，净持仓判定以
    // trade_fills.fill_qty 按 order_id 求和的权威成交量为准；但 trade_fills 有
    // OKX 窗口限制（早期满则无匹配），无匹配时回落 trade_orders.fill_sz 本身，
    // 不能回落 0 —— 否则旧单整组丢失（净持仓算成未归零）。
    const orders = await this.sql<OrderRow[]>`
      SELECT
        t.instrument_id, t.pos_side, t.side, t.order_id,
        COALESCE(f.real_fill, t.fill_sz::numeric)::text AS fill_sz,
        t.avg_px, t.c_time, t.u_time, t.pnl, t.fill_fee
      FROM trade_orders t
      LEFT JOIN (
        SELECT order_id, SUM(fill_qty::numeric) AS real_fill
        FROM trade_fills
        GROUP BY order_id
      ) f ON f.order_id = t.order_id
      WHERE COALESCE(f.real_fill, t.fill_sz::numeric) > 0
      ORDER BY t.instrument_id, t.pos_side, t.c_time ASC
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
      settled += await this.settleGroup(instrumentId, posSide, rows)
    }
    if (settled > 0) console.log(`[settler] settled ${settled} round_trip(s)`)
    return settled
  }

  /**
   * 用 LIFO 持仓账本结算单个 (instrument_id, pos_side) 组。
   *
   * @param instrumentId - 标的 ID（如 `BTC-USDT-SWAP`）
   * @param posSide - 持仓方向（`long` / `short`）
   * @param rows - 该组订单（按 `c_time` 升序）
   * @returns 本次新插入的 RoundTrip 数量
   */
  private async settleGroup(
    instrumentId: string,
    posSide: string,
    rows: OrderRow[],
  ): Promise<number> {
    const isLong = posSide === 'long'
    const openSide = isLong ? 'buy' : 'sell'
    const closeSide = isLong ? 'sell' : 'buy'

    const openQueue: OpenLeg[] = []
    let settled = 0

    for (const r of rows) {
      const qty = Number(r.fill_sz)
      if (Number.isNaN(qty) || qty <= 0) continue

      if (r.side === openSide) {
        // 开仓：入队（LIFO，最近开仓在队尾）
        openQueue.push({
          orderId: r.order_id,
          remaining: qty,
          cTime: r.c_time,
          avgPx: Number(r.avg_px) || 0,
        })
        continue
      }

      if (r.side !== closeSide) continue // 方向不匹配的订单忽略

      // 平仓：从队尾（最近开仓）依次冲抵
      let remaining = qty
      const consumed: OpenLeg[] = [] // 被本笔平仓完全冲抵的开仓（按冲抵顺序）
      while (remaining > EPSILON && openQueue.length > 0) {
        const top = openQueue[openQueue.length - 1]
        const take = Math.min(remaining, top.remaining)
        remaining -= take
        top.remaining -= take
        if (top.remaining <= EPSILON) {
          openQueue.pop()
          consumed.push(top)
        }
      }

      // 仅当本笔平仓**完全冲抵了至少一笔开仓**才结算（对应 OKX「全部平仓」事件）。
      // 部分平仓（开仓仍有剩余）不结算；无开仓可冲抵（orphan 平仓）亦不结算。
      const closedQty = qty - remaining
      if (consumed.length === 0 || closedQty <= EPSILON) continue

      const entryTime = consumed[consumed.length - 1].cTime // 最早被冲抵开仓的 c_time
      const exitTime = r.u_time ?? r.c_time // u_time 为 NULL 时回落 c_time，禁止 NULL 入库
      const entryOrderIds = consumed.map((c) => c.orderId)
      const exitOrderIds = [r.order_id]

      // net_pnl 在 settleOneRoundTrip 内计算（优先平仓单 pnl，否则 notional 回退）
      settled += await this.settleOneRoundTrip(
        instrumentId,
        posSide,
        entryOrderIds,
        exitOrderIds,
        entryTime,
        exitTime,
        r,
        consumed,
      )
    }
    return settled
  }

  /**
   * 结算单个 RoundTrip：幂等插入 `round_trips`，并关联复盘细节 `fill_detail_ids`。
   *
   * @param instrumentId - 标的 ID
   * @param posSide - 持仓方向（`long` / `short`）
   * @param entryOrderIds - 被平仓冲抵的开仓订单 ID 列表（按冲抵顺序）
   * @param exitOrderIds - 触发闭合的平仓订单 ID 列表
   * @param entryTime - 最早被冲抵开仓的 `c_time`
   * @param exitTime - 触发闭合的平仓单 `u_time`（NULL 回落 `c_time`）
   * @param closeOrder - 触发闭合的平仓单原始行（取 pnl / avg_px / fill_fee）
   * @param consumed - 被完全冲抵的开仓腿（取开仓额 / 手续费）
   * @returns 若新插入返回 1，幂等跳过返回 0
   */
  private async settleOneRoundTrip(
    instrumentId: string,
    posSide: string,
    entryOrderIds: string[],
    exitOrderIds: string[],
    entryTime: Date,
    exitTime: Date,
    closeOrder: OrderRow,
    consumed: OpenLeg[],
  ): Promise<number> {
    // 幂等：同 (instrument_id, side, exit_time) 已结算则跳过
    const existing = await this.sql<{ id: string }[]>`
      SELECT id FROM round_trips
      WHERE instrument_id = ${instrumentId} AND side = ${posSide} AND exit_time = ${exitTime}
      LIMIT 1
    `
    if (existing.length > 0) return 0

    // net_pnl：优先平仓单 pnl，否则回退 平仓额 - 开仓额 - 手续费
    let netPnl: number | null = null
    if (closeOrder.pnl != null && closeOrder.pnl !== '') {
      netPnl = Number(closeOrder.pnl)
    } else {
      const openNotional = consumed.reduce((s, c) => s + c.remaining * c.avgPx, 0)
      const closeNotional = Number(closeOrder.fill_sz) * (Number(closeOrder.avg_px) || 0)
      const fees = [...consumed.map((c) => 0), Number(closeOrder.fill_fee ?? 0)].reduce((s, f) => s + f, 0)
      // ponytail: 开仓手续费无逐笔明细，近似为 0；平仓单 fill_fee 已含该笔费用
      netPnl = closeNotional - openNotional - fees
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
    return 1
  }
}
