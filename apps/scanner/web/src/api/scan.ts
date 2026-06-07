import type { RuleMeta, ScanResponse } from '../types'

const API_BASE = '/api'

async function handleFetch<T>(url: string, options?: RequestInit): Promise<T> {
  try {
    const res = await fetch(url, options)
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(text || `请求失败: ${res.status}`)
    }
    return res.json()
  } catch (e) {
    if (e instanceof TypeError) throw new Error('网络错误')
    throw e
  }
}

/** 获取规则列表 */
export async function fetchRules(): Promise<RuleMeta[]> {
  return handleFetch<RuleMeta[]>(`${API_BASE}/rules`)
}

/** 执行全市场扫描 */
export async function scanAll(options: {
  source: string
  ruleType: string
}): Promise<ScanResponse> {
  return handleFetch<ScanResponse>(`${API_BASE}/scan-all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: options.source,
      rules: [{ type: options.ruleType, params: {} }],
    }),
  })
}
