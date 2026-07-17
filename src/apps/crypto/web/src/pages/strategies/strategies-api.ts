/** 前端 Token 管理工具（Bearer JWT 注入） */
import { authHeaders } from '../../auth/token'

/** 策略数据类型 */
export interface Strategy {
  strategy_id: string
  name: string
  detail_description: string | null
  market_type: string
  status: 'active' | 'inactive' | 'draft'
  created_at: number
  updated_at: number
  /** 允许索引访问（grid-engine TableView 需要 Record<string, unknown>） */
  [key: string]: unknown
}

const BASE = '/api/strategies'

/** 获取策略列表 */
export async function fetchStrategies(): Promise<Strategy[]> {
  const res = await fetch(BASE, { headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

/** 创建策略 */
export async function createStrategy(data: { name: string; detail_description?: string; status?: string }): Promise<Strategy> {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }))
    throw new Error(err.error || `创建失败: ${res.status}`)
  }
  return res.json()
}

/** 获取策略详情 */
export async function fetchStrategy(id: string): Promise<Strategy> {
  const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, { headers: { ...authHeaders() } })
  if (!res.ok) {
    if (res.status === 404) throw new Error('策略不存在')
    throw new Error(`请求失败: ${res.status}`)
  }
  return res.json()
}

/** 更新策略 */
export async function updateStrategy(id: string, data: { name?: string; detail_description?: string; status?: string }): Promise<Strategy> {
  const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '请求失败' }))
    throw new Error(err.error || `更新失败: ${res.status}`)
  }
  return res.json()
}
