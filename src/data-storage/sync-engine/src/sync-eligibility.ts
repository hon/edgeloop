/**
 * 将周期字符串转换为毫秒数。
 *
 * @param interval - 周期标识，如 '3m', '15m', '1h', '4h', '1D', '1W', '1M'
 * @returns 对应的毫秒数
 * @throws 未知周期时抛出
 */
export function parseIntervalToMs(interval: string): number {
  const map: Record<string, number> = {
    '3m': 180_000,
    '3M': 180_000,
    '15m': 900_000,
    '15M': 900_000,
    '1h': 3_600_000,
    '1H': 3_600_000,
    '4h': 14_400_000,
    '4H': 14_400_000,
    '1D': 86_400_000,
    '1d': 86_400_000,
    '1W': 604_800_000,
    '1w': 604_800_000,
    '1M': 2_592_000_000,
  }
  const ms = map[interval]
  if (ms === undefined) throw new Error(`未知周期: ${interval}`)
  return ms
}

/**
 * 获取本周一的 00:00 UTC 时间戳。
 *
 * @param now - 当前时间戳（ms）
 * @returns 本周一 00:00 UTC 的时间戳
 */
export function getWeeklyBoundary(now: number): number {
  const d = new Date(now)
  const day = d.getUTCDay()
  const daysSinceMonday = day === 0 ? 6 : day - 1
  d.setUTCDate(d.getUTCDate() - daysSinceMonday)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime()
}

/**
 * 获取本月 1 日的 00:00 UTC 时间戳。
 *
 * @param now - 当前时间戳（ms）
 * @returns 本月 1 日 00:00 UTC 的时间戳
 */
export function getMonthlyBoundary(now: number): number {
  const d = new Date(now)
  d.setUTCDate(1)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime()
}

export interface SyncEligibilityOptions {
  /** 最小同步间隔（ms），距上次同步不足此值则跳过 */
  minIntervalMs?: number
  /** 市场类型 */
  marketType?: 'crypto' | 'a-stock'
  /** A 股专用：本地收盘小时 */
  closeHour?: number
  /** A 股专用：本地收盘分钟 */
  closeMinute?: number
  /** A 股专用：本地时区偏移（分钟），如 Asia/Shanghai = 480 */
  timezoneOffsetMin?: number
}

/**
 * 判断指定周期当前是否需要同步。
 *
 * @param interval - K 线周期
 * @param lastSyncTime - 上次同步时间戳，undefined 表示从未同步
 * @param now - 当前时间戳
 * @param options - 可选配置
 * @returns true 表示需要同步
 */
export function isSyncEligible(
  interval: string,
  lastSyncTime: number | undefined,
  now: number,
  options?: SyncEligibilityOptions,
): boolean {
  // 标准化周期标识（兼容 '1d' 和 '1D' 等写法）
  const normalized = interval.replace(/[a-zA-Z]/g, c => c.toUpperCase())

  // 1. 从未同步 → 需要
  if (lastSyncTime === undefined) return true

  // 2. 最小间隔检查
  if (options?.minIntervalMs !== undefined) {
    if (now - lastSyncTime < options.minIntervalMs) return false
  }

  // 3. A 股收盘检查（仅对 1D）
  if (options?.marketType === 'a-stock' && normalized === '1D') {
    const offset = options.timezoneOffsetMin ?? 480
    const localNowMs = now + offset * 60_000
    const closeMs = (options.closeHour ?? 15) * 3_600_000 + (options.closeMinute ?? 0) * 60_000
    const todayClose = Math.floor(localNowMs / 86_400_000) * 86_400_000 + closeMs
    if (localNowMs < todayClose) return false
  }

  // 4. 获取最新完整周期的边界
  const boundary = getPeriodBoundary(normalized, now, options)

  // 5. lastSync < boundary → 有新 K 线
  return lastSyncTime < boundary
}

/**
 * 返回指定周期最新一个已完成周期的起始时间戳（毫秒）。
 */
function getPeriodBoundary(
  interval: string,
  now: number,
  options?: SyncEligibilityOptions,
): number {
  if (interval === '1W') {
    const b = getWeeklyBoundary(now)
    if (options?.marketType === 'a-stock') {
      const offset = options.timezoneOffsetMin ?? 480
      return b + (options.closeHour ?? 15) * 3_600_000 + (options.closeMinute ?? 0) * 60_000 - offset * 60_000
    }
    return b
  }

  if (interval === '1M') {
    const b = getMonthlyBoundary(now)
    if (options?.marketType === 'a-stock') {
      const offset = options.timezoneOffsetMin ?? 480
      return b + (options.closeHour ?? 15) * 3_600_000 + (options.closeMinute ?? 0) * 60_000 - offset * 60_000
    }
    return b
  }

  const periodMs = parseIntervalToMs(interval)
  return Math.floor(now / periodMs) * periodMs
}

/**
 * 获取当前所有需要同步的周期（按周期从小到大排序）。
 *
 * @param intervals - 可用周期列表
 * @param stateGetter - 给定周期返回 lastSyncTime，undefined 表示从未同步
 * @param now - 当前时间戳
 * @param optionsMap - 可选，interval → 配置项
 * @returns 排好序的合格周期数组
 */
export function getEligibleIntervals(
  intervals: string[],
  stateGetter: (interval: string) => number | undefined,
  now: number,
  optionsMap?: Record<string, { minIntervalMs?: number }>,
): string[] {
  return intervals
    .filter(inv => {
      const lastSync = stateGetter(inv)
      const opts = optionsMap?.[inv]
      return isSyncEligible(inv, lastSync, now, opts ? { minIntervalMs: opts.minIntervalMs } : undefined)
    })
    .sort((a, b) => parseIntervalToMs(a) - parseIntervalToMs(b))
}
