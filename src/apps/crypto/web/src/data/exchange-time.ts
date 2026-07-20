/**
 * 交易所时间显示工具。
 *
 * OKX 历史订单/成交时间（`cTime`/`uTime`/`fillTime`）API 返回的是 **UTC 毫秒 epoch**（客观绝对时刻），
 * 平台存储层也以 UTC 存储。
 * 但 OKX 客户端（中文用户默认、且绝大多数沿用）以 **UTC+8（北京时间）** 展示这些时间，
 * 而非真实 UTC——OKX 的 K 线/时间展示基准默认即 UTC+8（可在偏好中切 UTC，但罕见）。
 *
 * 因此所有交易相关页面统一按 **UTC+8（北京时间）** 渲染，使页面显示与 OKX 客户端一致，
 * 不再提供"本地/UTC"切换（中文用户本地时区本就是北京时间，切换无实际意义）。
 *
 * ⚠️ 历史陷阱：曾误按真实 UTC（`getUTC*`）渲染，导致与 OKX 客户端相差 8 小时（见 lesson-048）。
 *
 * @see {@link ../../../openspec/changes/exchange-time-display/specs/apps--crypto--exchange-time-display/spec.md}
 */

/** OKX 客户端展示所用时区偏移（毫秒）。OKX 默认以 UTC+8（北京时间）展示订单/成交时间。 */
const OKX_DISPLAY_OFFSET_MS = 8 * 60 * 60 * 1000

const pad2 = (n: number): string => String(n).padStart(2, '0')

/**
 * 将时间戳格式化为交易所时间展示结构（固定 UTC+8 / 北京时间，与 OKX 客户端一致）。
 *
 * 取「真实 UTC 分量 + 固定 +8 偏移」后的 UTC 分量，时间串即北京时间，不再附加时区后缀。
 *
 * @param ts - Unix 毫秒时间戳（number）或可解析为毫秒的字符串；也接受 ISO 日期字符串（如 `2026-07-19T07:41:40.776Z`）；非法值返回空结构不抛错。
 * @returns 含 `date`、`time`、`suffix` 的结构，可直接用于表格列渲染（`suffix` 恒为空串，保留字段仅为兼容调用方拼串）。
 */
export function formatExchangeTime(
  ts: number | string | undefined | null,
): { date: string; time: string; suffix: string } {
  let ms: number | undefined | null
  if (typeof ts === 'string') {
    const n = Number(ts)
    ms = Number.isNaN(n) ? new Date(ts).getTime() : n
  } else {
    ms = ts
  }
  if (ms === undefined || ms === null || Number.isNaN(ms)) {
    return { date: '', time: '', suffix: '' }
  }
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) {
    return { date: '', time: '', suffix: '' }
  }
  // OKX 展示时区固定 UTC+8：真实 UTC 分量叠加 +8 偏移得到 OKX 客户端所见时间（北京时间）
  const base = new Date(d.getTime() + OKX_DISPLAY_OFFSET_MS)
  const y = base.getUTCFullYear()
  const mo = base.getUTCMonth() + 1
  const da = base.getUTCDate()
  const h = base.getUTCHours()
  const mi = base.getUTCMinutes()
  const s = base.getUTCSeconds()
  const date = `${y}-${pad2(mo)}-${pad2(da)}`
  const time = `${pad2(h)}:${pad2(mi)}:${pad2(s)}`
  return { date, time, suffix: '' }
}

/**
 * 将时间戳格式化为完整时间字符串（含后缀）。
 *
 * 例如返回 `2026-07-17 22:37:21 UTC+8`。
 *
 * @param ts - Unix 毫秒时间戳或可解析字符串；非法值返回空字符串不抛错。
 * @returns 完整时间字符串，非法输入返回 `''`。
 */
export function formatExchangeTimeStr(
  ts: number | string | undefined | null,
): string {
  const { date, time, suffix } = formatExchangeTime(ts)
  if (!date && !time) return ''
  return `${date} ${time} ${suffix}`.trim()
}
