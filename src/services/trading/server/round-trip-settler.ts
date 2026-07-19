/**
 * RoundTrip 结算器 — trading 聚合进程内后台任务（Phase A）。
 *
 * 主数据源为 `trade_orders`（OKX `/trade/orders-history`，无 2~3 天窗口限制），
 * 提供时间序、定价（`avg_px`/`pnl`/`fee`）与复盘字段；净持仓所需的**成交量**以
 * `trade_fills.fill_qty` 按 `order_id` 汇总为准（OKX 拆单时 `trade_orders.fill_sz` 汇总不全）。
 *
 * RoundTrip 定义（交易逻辑，非个人偏好）：同一 `instrument_id + pos_side`，
 * 从开仓（中间可加仓/减仓）到**持仓全部平仓归零**，构成一个完整 RoundTrip。
 * 聚合算法按 `c_time` 顺序扫描该组订单，维护累计持仓游标；每当累计持仓从非 0 回到 0，
 * 即切出一个 RoundTrip（exit_time = 触发归零那笔的 u_time）。归零后下一笔若再开仓则开启新 RoundTrip。
 * 剩余未平仓持仓（net 始终未归零）不结算——对应真实仍持仓的头寸。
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
   * 单次差量聚合：扫描 `trade_orders`，按 (instrument_id, pos_side) 分组后，
   * 以「持仓归零边界」切分多个 closed RoundTrip（开仓→加/减仓→全平 = 一个 RoundTrip），
   * 随后关联 `trade_fills` 细节写入 `fill_detail_ids`。
   *
   * @returns 本次新结算的 round_trip 数量
   */
  async runOnce(): Promise<number> {
    // ponytail: trade_orders.fill_sz 在 OKX 拆单时汇总不全，净持仓判定以
    // trade_fills.fill_qty 按 order_id 求和的权威成交量为准；但 trade_fills 有
    // OKX 窗口限制（早期满则无匹配），无匹配时必须回落 trade_orders.fill_sz
    // 本身（旧算法数据源），不能回落 0 —— 否则旧单整组丢失（净持仓算成未归零）。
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

      // 按时间顺序扫描，维护累计持仓游标；每当累计持仓从非 0 回到 0，切出一个 RoundTrip。
      // 未归零（仍有未平持仓）的部分不结算。
      let net = 0
      let rtOrders: OrderRow[] = []
      let hasBuy = false
      for (const r of rows) {
        const qty = Number(r.fill_sz)
        if (Number.isNaN(qty)) continue
        if (r.side === 'buy') hasBuy = true

        const before = net
        net += r.side === 'buy' ? qty : -qty
        rtOrders.push(r)

        // 触发归零：累计持仓从非 0 回到 0 → 一个完整 RoundTrip 结束（exit 为当前这笔）。
        // 用容差比较：fill_sz 经 Number() 转 double 累加后，完全平仓的真实误差约 1e-15 量级，
        // 严格 === 0 会漏判归零边界。EPSILON=1e-9 远小于 OKX 最小变动单位（0.001），
        // 不会把 BTC 净 +0.09 这类真实未平持仓误判为归零。
        const justClosed = before !== 0 && Math.abs(net) < 1e-9
        if (justClosed && hasBuy) {
          settled += await this.settleOneRoundTrip(instrumentId, posSide, rtOrders)
          // 重置，开启下一个 RoundTrip
          rtOrders = []
          hasBuy = false
        }
      }
      // net !== 0：仍有未平仓持仓，不结算（正确：对应真实仍持仓的头寸）
    }
    if (settled > 0) console.log(`[settler] settled ${settled} round_trip(s)`)
    return settled
  }

  /**
   * 结算单个 RoundTrip：幂等插入 `round_trips`，并关联复盘细节 `fill_detail_ids`。
   *
   * @param instrumentId - 标的 ID（如 `BTC-USDT-SWAP`）
   * @param posSide - 持仓方向（`long` / `short`）
   * @param rtOrders - 构成一个 RoundTrip 的订单序列（按时间升序，首尾持仓归零）
   * @returns 若新插入返回 1，幂等跳过返回 0
   */
  private async settleOneRoundTrip(
    instrumentId: string,
    posSide: string,
    rtOrders: OrderRow[],
  ): Promise<number> {
    // 开/平仓方向按 pos_side 推导（禁止写死 side）：
    //   long  : buy=开仓(entry) / sell=平仓(exit)
    //   short : sell=开仓(entry) / buy =平仓(exit)
    const isLong = posSide === 'long'
    const openSide = isLong ? 'buy' : 'sell'
    const closeSide = isLong ? 'sell' : 'buy'
    const entryOrders = rtOrders.filter((r) => r.side === openSide)
    const exitOrders = rtOrders.filter((r) => r.side === closeSide)
    const entryTime = entryOrders[0]?.c_time ?? rtOrders[0].c_time
    const exitTime = exitOrders.length > 0
      ? (exitOrders[exitOrders.length - 1].u_time ?? exitOrders[exitOrders.length - 1].c_time)
      : rtOrders[rtOrders.length - 1].c_time

    // 幂等：同 (instrument_id, side, exit_time) 已结算则跳过
    const existing = await this.sql<{ id: string }[]>`
      SELECT id FROM round_trips
      WHERE instrument_id = ${instrumentId} AND side = ${posSide} AND exit_time = ${exitTime}
      LIMIT 1
    `
    if (existing.length > 0) return 0

    const entryOrderIds = entryOrders.map((r) => r.order_id)
    const exitOrderIds = exitOrders.map((r) => r.order_id)

    // net_pnl：优先平仓单 pnl 之和，否则回退 平仓额 - 开仓额 - 手续费
    const closedOrders = exitOrders.filter((r) => r.pnl != null && r.pnl !== '')
    let netPnl: number | null = null
    if (closedOrders.length > 0) {
      netPnl = closedOrders.reduce((s, r) => s + Number(r.pnl), 0)
    } else {
      const openNotional = entryOrders.reduce((s, r) => s + Number(r.fill_sz) * Number(r.avg_px), 0)
      const closeNotional = exitOrders.reduce((s, r) => s + Number(r.fill_sz) * Number(r.avg_px), 0)
      const fees = rtOrders.reduce((s, r) => s + Number(r.fill_fee ?? 0), 0)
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
