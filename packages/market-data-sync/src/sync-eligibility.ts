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
    '15m': 900_000,
    '1h': 3_600_000,
    '4h': 14_400_000,
    '1D': 86_400_000,
    '1W': 604_800_000,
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
