/** 字段类型（与后端 FieldTypeRegistry 对齐） */
export type FieldType =
  | 'text' | 'number' | 'select' | 'score'
  | 'tags' | 'date' | 'multi-select'

/** 单字段定义 */
export interface SummaryFieldDef {
  id: string
  type: FieldType
  label: string
  required?: boolean
  options?: Array<{ label: string; value: string | number }>
}

/** 总结模板 */
export interface SummaryTemplate {
  id: string
  trader_id?: string
  name: string
  strategy_id?: string | null
  description?: string | null
  fields: SummaryFieldDef[]
  created_at?: string
  updated_at?: string
  [key: string]: unknown
}

/** RoundTrip（后端 round_trips 表 + instruments 关联） */
export interface RoundTrip {
  id: string
  instrument_id: string
  side: 'long' | 'short'
  strategy_id?: string | null
  entry_order_ids: string[]
  exit_order_ids: string[]
  entry_time: string
  exit_time: string
  net_pnl: string | number | null
  status: 'open' | 'closed'
  exchange?: string
  symbol?: string
  instrument_name?: string
  [key: string]: unknown
}

/** 总结记录 */
export interface SummaryRecord {
  id: string
  trader_id?: string
  round_trip_id: string
  template_id?: string | null
  template_snapshot?: SummaryFieldDef[] | null
  answers: Record<string, unknown>
  created_at?: string
  updated_at?: string
  [key: string]: unknown
}

const BASE = '/api/summary'

function toNumber(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isNaN(n) ? null : n
}

/**
 * 将后端 round_trips 行归一化为前端 RoundTrip（net_pnl 转 number）。
 *
 * @param r - 后端原始行（Record 形式）
 * @returns 归一化后的 RoundTrip
 */
export function normalizeRoundTrip(r: Record<string, unknown>): RoundTrip {
  return {
    ...r,
    net_pnl: toNumber(r.net_pnl),
    side: (r.side as 'long' | 'short') ?? 'long',
    status: (r.status as 'open' | 'closed') ?? 'closed',
  } as RoundTrip
}

// ─── 模板 API ───

/** 获取模板列表 */
export async function fetchTemplates(): Promise<SummaryTemplate[]> {
  const res = await fetch(`${BASE}/templates`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

/** 获取单个模板 */
export async function fetchTemplate(id: string): Promise<SummaryTemplate> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

/** 创建模板 */
export async function createTemplate(data: Pick<SummaryTemplate, 'name' | 'description' | 'strategy_id' | 'fields'>): Promise<SummaryTemplate> {
  const res = await fetch(`${BASE}/templates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`创建失败: ${res.status}`)
  return res.json()
}

/** 更新模板 */
export async function updateTemplate(id: string, data: Partial<Pick<SummaryTemplate, 'name' | 'description' | 'strategy_id' | 'fields'>>): Promise<SummaryTemplate> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`更新失败: ${res.status}`)
  return res.json()
}

/** 删除模板 */
export async function deleteTemplate(id: string): Promise<void> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`删除失败: ${res.status}`)
}

// ─── RoundTrip API ───

/**
 * 获取已结算 RoundTrip 列表（真实数据，供写总结页选择）。
 *
 * @returns 归一化后的 RoundTrip 数组
 */
export async function fetchRoundTrips(): Promise<RoundTrip[]> {
  const res = await fetch(`${BASE}/round-trips`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  const rows = await res.json() as Record<string, unknown>[]
  return rows.map(normalizeRoundTrip)
}

// ─── 总结 API ───

/** 获取总结列表 */
export async function fetchSummaries(): Promise<SummaryRecord[]> {
  const res = await fetch(`${BASE}`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

/** 获取单个总结 */
export async function fetchSummary(id: string): Promise<SummaryRecord> {
  const res = await fetch(`${BASE}/${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

/** 创建总结（同一 round_trip_id 后端走 upsert） */
export async function createSummary(data: { round_trip_id: string; template_id?: string; answers: Record<string, unknown> }): Promise<SummaryRecord> {
  const res = await fetch(`${BASE}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`创建失败: ${res.status}`)
  return res.json()
}

/** 更新总结 */
export async function updateSummary(id: string, data: { template_id?: string | null; answers?: Record<string, unknown> }): Promise<SummaryRecord> {
  const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`更新失败: ${res.status}`)
  return res.json()
}

/** 删除总结 */
export async function deleteSummary(id: string): Promise<void> {
  const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`删除失败: ${res.status}`)
}
