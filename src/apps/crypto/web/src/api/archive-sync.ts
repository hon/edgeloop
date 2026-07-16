/**
 * 归档同步 best-effort 触发（ADR-005 的 2D 页面触发路径）。
 *
 * 当用户访问交易记录/台账页面时，fire-and-forget 触发一次 sync-engine 的归档同步，
 * 后台补齐最近成交/订单数据。请求失败静默忽略，不阻塞主查询、不改变 loading 状态。
 * 同 session 内对每个类型只触发一次（sessionStorage 去重）。
 */

/** 可导出的触发类型。 */
export type ArchiveSyncType = 'fills' | 'orders'

/** 已触发标记键前缀。 */
const TRIGGERED_KEY = 'archive-sync:triggered'

/** 读取本 session 已触发的类型集合。 */
function getTriggered(): Record<string, boolean> {
  try {
    return JSON.parse(sessionStorage.getItem(TRIGGERED_KEY) ?? '{}') as Record<string, boolean>
  } catch {
    return {}
  }
}

/** 标记某类型已触发。 */
function markTriggered(type: ArchiveSyncType): void {
  const set = getTriggered()
  set[type] = true
  sessionStorage.setItem(TRIGGERED_KEY, JSON.stringify(set))
}

/**
 * 触发一次归档同步（best-effort，fire-and-forget）。
 *
 * 同 session 内对同一 `type` 只发一次请求；失败静默吞掉。
 *
 * @param type - 触发类型：`fills` 补齐成交明细，`orders` 补齐历史订单
 */
export function triggerArchiveSync(type: ArchiveSyncType): void {
  const triggered = getTriggered()
  if (triggered[type]) return
  markTriggered(type)
  fetch('/api/archive-sync/trigger', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type }),
  }).catch(() => {
    // best-effort：触发失败不影响主流程，且不重试（去重已标记，避免刷屏）
  })
}
