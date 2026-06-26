import type { Swing } from './zigzag-utils'

// ── 类型 ──

/** CHoCH（Change of Character）检测事件 */
export interface CHoCHEvent {
  /** 'bullish' = 下跌→上涨, 'bearish' = 上涨→下跌 */
  type: 'bullish' | 'bearish'
  /** CHoCH 发生的 swing 在 swings 数组中的索引 */
  swingIndex: number
  /** 触发 CHoCH 的反向极点 swing 索引（swingIndex - 1） */
  triggerSwingIndex: number
  /** 被突破的价位 */
  brokenLevel: number
  /** 突破方向 */
  direction: 'up' | 'down'
}

// ── Helper ──

/**
 * 从 Zigzag 摆动点中检测所有 CHoCH（Change of Character）信号。
 *
 * **Bullish CHoCH**（下跌→上涨）：取最后 3 个高点：
 *   1. h[-3].price > h[-2].price（前两个高点递减 → 下降背景）
 *   2. h[-1].price > h[-3].price（当前高点突破第一个降低的高点）
 *
 * **Bearish CHoCH**（上涨→下跌）：取最后 3 个低点：
 *   1. l[-3].price < l[-2].price（前两个低点递增 → 上升背景）
 *   2. l[-1].price < l[-3].price（当前低点跌破第一个升高的低点）
 *
 * 要求至少 3 个同类型摆动点。扫描所有满足条件的连续三元组，
 * 返回按时间顺序排列的 CHoCH 事件数组。
 *
 * @param swings - Zigzag 摆动点序列
 * @returns CHoCH 事件数组，不存在则返回空数组
 *
 * @example
 * ```ts
 * // 下降趋势后 bullish CHoCH
 * const swings = [
 *   { index: 0, price: 110, type: 'high' },
 *   { index: 2, price: 108, type: 'high' },  // lower high
 *   { index: 4, price: 115, type: 'high' },  // broke above 110 → CHoCH
 * ]
 * const events = findCHoCHs(swings)
 * ```
 */
export function findCHoCHs(swings: Swing[]): CHoCHEvent[] {
  const events: CHoCHEvent[] = []
  if (swings.length < 6) return events // 至少 3 高点 + 3 低点

  // 分离 highs 和 lows，记录在 swings 中的索引
  const highs: Array<{ swing: Swing; swingIndex: number }> = []
  const lows: Array<{ swing: Swing; swingIndex: number }> = []
  for (let i = 0; i < swings.length; i++) {
    if (swings[i].type === 'high') highs.push({ swing: swings[i], swingIndex: i })
    else lows.push({ swing: swings[i], swingIndex: i })
  }

  // 扫描连续 3 个高点，检测 Bullish CHoCH
  if (highs.length >= 3) {
    for (let i = 2; i < highs.length; i++) {
      const h0 = highs[i - 2].swing
      const h1 = highs[i - 1].swing
      const h2 = highs[i].swing

      // 下降背景：前两个高点递减
      if (h0.price > h1.price && h2.price > h0.price) {
        events.push({
          type: 'bullish',
          swingIndex: highs[i].swingIndex,
          triggerSwingIndex: highs[i].swingIndex - 1,
          brokenLevel: h0.price,
          direction: 'up',
        })
      }
    }
  }

  // 扫描连续 3 个低点，检测 Bearish CHoCH
  if (lows.length >= 3) {
    for (let i = 2; i < lows.length; i++) {
      const l0 = lows[i - 2].swing
      const l1 = lows[i - 1].swing
      const l2 = lows[i].swing

      // 上升背景：前两个低点递增
      if (l0.price < l1.price && l2.price < l0.price) {
        events.push({
          type: 'bearish',
          swingIndex: lows[i].swingIndex,
          triggerSwingIndex: lows[i].swingIndex - 1,
          brokenLevel: l0.price,
          direction: 'down',
        })
      }
    }
  }

  return events
}

/**
 * 找到最后一个 CHoCH 信号对应的 swing 索引。
 *
 * 在 `findCHoCHs` 返回的全部事件中取顺序最后一个（时间最近），
 * 返回其 swing 数组索引。不存在 CHoCH 时返回 null。
 *
 * @param swings - Zigzag 摆动点序列
 * @returns 最后一个 CHoCH 的 swing 索引，不存在则返回 null
 *
 * @example
 * ```ts
 * const idx = findLastCHoCH(swings)
 * if (idx !== null) {
 *   const triggerIndex = idx - 1  // CHoCH 前的反向极点
 *   const currentSwings = swings.slice(triggerIndex)
 * }
 * ```
 */
export function findLastCHoCH(swings: Swing[]): number | null {
  const events = findCHoCHs(swings)
  if (events.length === 0) return null
  return events[events.length - 1].swingIndex
}
