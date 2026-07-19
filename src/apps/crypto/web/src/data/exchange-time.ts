/**
 * 交易所时间显示工具。
 *
 * OKX 历史订单/成交时间均为 UTC 毫秒 epoch，平台存储层也以 UTC 存储。
 * 此前各页面用浏览器本地时区渲染，导致与 OKX 客户端（UTC 基准）相差时区偏移，
 * 开仓/平仓时间对不上、复盘错乱。本模块统一以「交易所 UTC 基准」展示，
 * 并允许用户切换为本地时区，偏好持久化于 localStorage。
 *
 * @see {@link ../../../openspec/changes/exchange-time-display/specs/apps--crypto--exchange-time-display/spec.md}
 */

/** 时间显示基准偏好。 */
export type TimeDisplayPref = 'utc' | 'local'

const TZ_PREF_KEY = 'edgeloop.timezone-pref'

const pad2 = (n: number): string => String(n).padStart(2, '0')

/**
 * 将时间戳格式化为交易所时间展示结构。
 *
 * - `utc`（默认）：取 UTC 分量，后缀 `UTC`，如 `14:37:21` + `UTC`。
 * - `local`：取浏览器本地分量，后缀为 `±HH:MM`（如 `+08:00`）。
 *
 * @param ts - Unix 毫秒时间戳（number）或可解析为毫秒的字符串；非法值返回空结构不抛错。
 * @param pref - 显示基准，缺省时读取 localStorage 偏好（默认 `utc`）。
 * @returns 含 `date`、`time`、`suffix` 的结构，可直接用于表格列渲染。
 */
export function formatExchangeTime(
  ts: number | string | undefined | null,
  pref?: TimeDisplayPref,
): { date: string; time: string; suffix: string } {
  const ms = typeof ts === 'string' ? Number(ts) : ts
  if (ms === undefined || ms === null || Number.isNaN(ms as number)) {
    return { date: '', time: '', suffix: '' }
  }
  const d = new Date(ms as number)
  if (Number.isNaN(d.getTime())) {
    return { date: '', time: '', suffix: '' }
  }
  const useLocal = (pref ?? getTimeDisplayPref()) === 'local'
  const y = useLocal ? d.getFullYear() : d.getUTCFullYear()
  const mo = useLocal ? d.getMonth() + 1 : d.getUTCMonth() + 1
  const da = useLocal ? d.getDate() : d.getUTCDate()
  const h = useLocal ? d.getHours() : d.getUTCHours()
  const mi = useLocal ? d.getMinutes() : d.getUTCMinutes()
  const s = useLocal ? d.getSeconds() : d.getUTCSeconds()
  const date = `${y}-${pad2(mo)}-${pad2(da)}`
  const time = `${pad2(h)}:${pad2(mi)}:${pad2(s)}`
  const suffix = useLocal ? localOffsetSuffix() : 'UTC'
  return { date, time, suffix }
}

/**
 * 将时间戳格式化为完整时间字符串（含后缀）。
 *
 * 例如 UTC 模式返回 `2026-07-17 14:37:21 UTC`，本地模式返回 `2026-07-17 22:37:21 +08:00`。
 *
 * @param ts - Unix 毫秒时间戳或可解析字符串；非法值返回空字符串不抛错。
 * @param pref - 显示基准，缺省时读取 localStorage 偏好（默认 `utc`）。
 * @returns 完整时间字符串，非法输入返回 `''`。
 */
export function formatExchangeTimeStr(
  ts: number | string | undefined | null,
  pref?: TimeDisplayPref,
): string {
  const { date, time, suffix } = formatExchangeTime(ts, pref)
  if (!date && !time) return ''
  return `${date} ${time} ${suffix}`.trim()
}

/**
 * 读取时间显示偏好。
 *
 * @returns 偏好值；localStorage 无键或值非法时返回默认 `'utc'`。
 */
export function getTimeDisplayPref(): TimeDisplayPref {
  try {
    const v = localStorage.getItem(TZ_PREF_KEY)
    return v === 'local' || v === 'utc' ? v : 'utc'
  } catch {
    return 'utc'
  }
}

/**
 * 写入时间显示偏好。
 *
 * @param pref - 要持久化的基准偏好。
 */
export function setTimeDisplayPref(pref: TimeDisplayPref): void {
  // 运行时兜底校验：防止非法值污染 localStorage（TS 类型断言无法在运行时拦截）
  if (pref !== 'utc' && pref !== 'local') return
  try {
    localStorage.setItem(TZ_PREF_KEY, pref)
  } catch {
    // localStorage 不可用时静默忽略（如隐私模式），不影响内存态使用
  }
}

/**
 * 计算本地时区偏移后缀（如 `+08:00`、`-05:30`）。
 * @returns `±HH:MM` 形式的本地偏移。
 */
function localOffsetSuffix(): string {
  const offsetMin = -new Date().getTimezoneOffset()
  const sign = offsetMin >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMin)
  return `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
}
