import type { RuleMeta, ScanResponse } from '../types'

const API_BASE = '/api'

/** 获取规则列表 */
export async function fetchRules(): Promise<RuleMeta[]> {
  const res = await fetch(`${API_BASE}/rules`)
  if (!res.ok) throw new Error(`获取规则列表失败: ${res.statusText}`)
  return res.json()
}

/** 执行全市场扫描 */
export async function scanAll(options: {
  source: string
  ruleType: string
}): Promise<ScanResponse> {
  const res = await fetch(`${API_BASE}/scan-all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: options.source,
      rules: [{ type: options.ruleType, params: {} }],
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || `扫描失败: ${res.statusText}`)
  }
  return res.json()
}
