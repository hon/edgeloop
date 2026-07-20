/**
 * 交易所时间显示工具。
 *
 * OKX 历史订单/成交时间（`cTime`/`uTime`）API 返回的是 **UTC 毫秒 epoch**（客观绝对时刻），
 * 平台存储层也以 UTC 存储。
 * 但 OKX 客户端（中文用户默认、且绝大多数沿用）以 **UTC+8（北京时间）** 展示这些时间，
 * 而非真实 UTC——OKX 的 K 线/时间展示基准默认即 UTC+8（可在偏好中切 UTC，但罕见）。
 *
 * 此前各页面用浏览器本地时区渲染，导致与 OKX 客户端相差时区偏移。本模块统一以
 * 「OKX 客户端所见时区（UTC+8）」为 `utc` 模式的渲染基准，使页面默认显示
 * 与 OKX 客户端一致；并允许用户切换为浏览器本地时区，偏好持久化于 localStorage。
 *
 * ⚠️ 历史陷阱：`utc` 模式并非「真实 UTC」，而是「OKX 客户端展示时区 UTC+8」。
 * 若误按真实 UTC 渲染，会与 OKX 客户端相差 8 小时（见 lesson / 本文件修复）。
 *
 * @see {@link ../../../openspec/changes/exchange-time-display/specs/apps--crypto--exchange-time-display/spec.md}
 */

/** 时间显示基准偏好。`utc` = 对齐 OKX 客户端展示时区（UTC+8），`local` = 浏览器本地时区。 */
export type TimeDisplayPref = 'utc' | 'local'

const TZ_PREF_KEY = 'edgeloop.timezone-pref'

/** OKX 客户端展示所用时区偏移（毫秒）。OKX 默认以 UTC+8（北京时间）展示订单/成交时间。 */
const OKX_DISPLAY_OFFSET_MS = 8 * 60 * 60 * 1000

const pad2 = (n: number): string => String(n).padStart(2, '0')

/**
 * 将时间戳格式化为交易所时间展示结构。
 *
 * - `utc`（默认）：按 **OKX 客户端展示时区（UTC+8，北京时间）** 取分量，
 *   后缀 `UTC+8`，如 `22:37:21` + `UTC+8`。OKX 客户端默认以 UTC+8 展示订单/成交时间，
 *   故取本地分量 + 固定 +8 偏移，使页面默认显示与 OKX 客户端一致。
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
  // OKX 展示时区固定 UTC+8：先取真实 UTC 分量，再叠加 +8 偏移得到 OKX 客户端所见时间
  const base = useLocal ? d : new Date(d.getTime() + OKX_DISPLAY_OFFSET_MS)
  const y = base.getUTCFullYear()
  const mo = base.getUTCMonth() + 1
  const da = base.getUTCDate()
  const h = base.getUTCHours()
  const mi = base.getUTCMinutes()
  const s = base.getUTCSeconds()
  const date = `${y}-${pad2(mo)}-${pad2(da)}`
  const time = `${pad2(h)}:${pad2(mi)}:${pad2(s)}`
  const suffix = useLocal ? localOffsetSuffix() : 'UTC+8'
  return { date, time, suffix }
}

/**
 * 将时间戳格式化为完整时间字符串（含后缀）。
 *
 * 例如 UTC 模式（对齐 OKX 客户端）返回 `2026-07-17 22:37:21 UTC+8`，本地模式返回 `2026-07-17 22:37:21 +08:00`。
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
