/** 评分选项 */
export interface ScoreOption {
  label: string
  value: number
  default?: boolean
}

/** 检查项：勾选或打分 */
export interface CheckItem {
  id: string
  type: 'check' | 'score'
  label: string
  description: string
  category?: string
  required?: boolean
  options?: ScoreOption[]
}

/** 建议文案 */
export interface SuggestionItem {
  label: string
  score: number
  description: string
}

/** 检查模版 */
export interface PretradeTemplate {
  id: string
  name: string
  strategy_id?: string
  strategy_name?: string
  description: string
  items: CheckItem[]
  suggestions: SuggestionItem[]
  created_at: number
  updated_at: number
  /** 允许索引访问（grid-engine TableView 需要 Record<string, unknown>） */
  [key: string]: unknown
}

/** 检查结果项 */
export interface CheckResultItem {
  item_id: string
  type: 'check' | 'score'
  label: string
  checked: boolean
  score_value?: number
  remark?: string
}

/** 检查记录 */
export interface PretradeCheck {
  id: string
  template_id: string
  instrument_id?: string | null
  /** 模板快照（template.items, template.suggestions 等） */
  template: { items?: CheckItem[]; suggestions?: SuggestionItem[]; name?: string; [key: string]: unknown }
  /** 用户作答 */
  answers: CheckResultItem[] | Record<string, unknown>
  status: 'passed' | 'failed' | 'pending'
  score?: number
  note?: string
  checked_at: number
  created_at: number
  /** 允许索引访问（grid-engine TableView 需要 Record<string, unknown>） */
  [key: string]: unknown
}

const BASE = '/api/pretrade'

/** 策略（下拉选择用） */
export interface StrategyOption {
  strategy_id: string
  name: string
}

// ─── 策略查询 ───

export async function fetchStrategies(): Promise<StrategyOption[]> {
  const res = await fetch('/api/strategies')
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

// ─── Template API ───

export async function fetchTemplates(): Promise<PretradeTemplate[]> {
  const res = await fetch(`${BASE}/templates`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

export async function fetchTemplate(id: string): Promise<PretradeTemplate> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

export async function createTemplate(data: Omit<PretradeTemplate, 'id' | 'created_at' | 'updated_at'>): Promise<PretradeTemplate> {
  const res = await fetch(`${BASE}/templates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`创建失败: ${res.status}`)
  return res.json()
}

export async function updateTemplate(id: string, data: Partial<PretradeTemplate>): Promise<PretradeTemplate> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`更新失败: ${res.status}`)
  return res.json()
}

export async function deleteTemplate(id: string): Promise<void> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`删除失败: ${res.status}`)
}

// ─── Check API ───

export async function fetchChecks(): Promise<PretradeCheck[]> {
  try {
    const res = await fetch(`${BASE}/checks`)
    if (!res.ok) throw new Error(`请求失败: ${res.status}`)
    const data: PretradeCheck[] = await res.json()
    return data.length > 0 ? data : MOCK_CHECKS
  } catch {
    return MOCK_CHECKS
  }
}

export async function fetchCheck(id: string): Promise<PretradeCheck> {
  const res = await fetch(`${BASE}/checks/${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

/** 创建检查记录 */
export async function createCheck(data: {
  template_id: string
  instrument_id?: string | null
  answers: CheckResultItem[]
  score?: number
  status: 'passed' | 'failed' | 'pending'
  note?: string
}): Promise<PretradeCheck> {
  const res = await fetch(`${BASE}/checks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`创建失败: ${res.status}`)
  return res.json()
}

/** 更新检查记录 */
export async function updateCheck(id: string, data: {
  answers: CheckResultItem[]
  score?: number
  status: 'passed' | 'failed' | 'pending'
  note?: string
}): Promise<PretradeCheck> {
  const res = await fetch(`${BASE}/checks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`更新失败: ${res.status}`)
  return res.json()
}

// ─── Mock 数据（开发阶段使用） ───

export const MOCK_TEMPLATES: PretradeTemplate[] = [
  {
    id: 'tmpl-1',
    name: 'BTC 永续开仓检查',
    description: 'BTC 永续合约开仓前的标准检查模版',
    suggestions: [
      { label: '强烈建议开仓', score: 80, description: '所有条件均达标，趋势强劲' },
      { label: '谨慎开仓', score: 60, description: '多数条件满足，注意风险' },
      { label: '暂不开仓', score: 40, description: '多项条件不达标，建议观望' },
    ],
    items: [
      { id: 'c1', type: 'check', label: '账户余额充足', description: '账户 USDT 余额是否足够开仓', required: true },
      { id: 'c2', type: 'check', label: '市场深度正常', description: '买卖盘口深度是否充足', category: '标的条件' },
      { id: 'c3', type: 'check', label: '当前无持仓', description: '同一方向的仓位是否已平', required: true },
      { id: 's1', type: 'score', label: '趋势强度评分', description: '多周期趋势一致性评估', category: '标的条件', options: [{ label: '强', value: 100 }, { label: '中', value: 60 }, { label: '弱', value: 20 }] },
      { id: 's2', type: 'score', label: '波动率风险评分', description: '当前波动率水平评估', options: [{ label: '低波动', value: 80 }, { label: '中波动', value: 50, default: true }, { label: '高波动', value: 20 }] },
    ],
    created_at: Date.now() - 86400000 * 7,
    updated_at: Date.now() - 86400000,
  },
  {
    id: 'tmpl-2',
    name: 'ETH 网格交易检查',
    description: 'ETH 网格交易启动前的检查模版',
    suggestions: [
      { label: '可以启动', score: 70, description: '条件充分，可启动网格' },
      { label: '检查后启动', score: 40, description: '部分条件不满足，建议检查' },
    ],
    items: [
      { id: 'c1', type: 'check', label: 'API 连接正常', description: '交易所 API 连接状态', required: true },
      { id: 'c2', type: 'check', label: '网格参数有效', description: '上下限、网格数量是否合理' },
      { id: 's1', type: 'score', label: '市场情绪评分', description: '社交媒体情绪分析', options: [{ label: '积极', value: 100 }, { label: '中性', value: 50, default: true }, { label: '消极', value: 0 }] },
    ],
    created_at: Date.now() - 86400000 * 3,
    updated_at: Date.now() - 86400000,
  },
]

export const MOCK_CHECKS: PretradeCheck[] = [
  {
    id: 'chk-1',
    template_id: 'tmpl-1',
    template: { name: 'BTC 永续开仓检查' },
    answers: [
      { item_id: 'c1', type: 'check', label: '账户余额充足', checked: true },
      { item_id: 'c2', type: 'check', label: '市场深度正常', checked: true },
      { item_id: 'c3', type: 'check', label: '当前无持仓', checked: true },
      { item_id: 's1', type: 'score', label: '趋势强度评分', checked: true, score_value: 82 },
      { item_id: 's2', type: 'score', label: '波动率风险评分', checked: true, score_value: 65 },
    ],
    status: 'passed',
    score: 73,
    checked_at: Date.now() - 3600000,
    created_at: Date.now() - 3600000,
  },
  {
    id: 'chk-2',
    template_id: 'tmpl-1',
    template: { name: 'BTC 永续开仓检查' },
    answers: [
      { item_id: 'c1', type: 'check', label: '账户余额充足', checked: true },
      { item_id: 'c2', type: 'check', label: '市场深度正常', checked: false },
      { item_id: 'c3', type: 'check', label: '当前无持仓', checked: true },
      { item_id: 's1', type: 'score', label: '趋势强度评分', checked: true, score_value: 45 },
      { item_id: 's2', type: 'score', label: '波动率风险评分', checked: true, score_value: 30 },
    ],
    status: 'failed',
    score: 37,
    checked_at: Date.now() - 7200000,
    created_at: Date.now() - 7200000,
  },
  {
    id: 'chk-3',
    template_id: 'tmpl-2',
    template: { name: 'ETH 网格交易检查' },
    answers: [
      { item_id: 'c1', type: 'check', label: 'API 连接正常', checked: true },
      { item_id: 'c2', type: 'check', label: '网格参数有效', checked: true },
      { item_id: 's1', type: 'score', label: '市场情绪评分', checked: true, score_value: 78 },
    ],
    status: 'passed',
    score: 78,
    checked_at: Date.now() - 86400000,
    created_at: Date.now() - 86400000,
  },
  {
    id: 'chk-4',
    template_id: 'tmpl-1',
    template: { name: 'BTC 永续开仓检查' },
    answers: [
      { item_id: 'c1', type: 'check', label: '账户余额充足', checked: false },
      { item_id: 'c2', type: 'check', label: '市场深度正常', checked: false },
      { item_id: 'c3', type: 'check', label: '当前无持仓', checked: false },
      { item_id: 's1', type: 'score', label: '趋势强度评分', checked: false },
      { item_id: 's2', type: 'score', label: '波动率风险评分', checked: false },
    ],
    status: 'pending',
    checked_at: Date.now() - 86400000 * 2,
    created_at: Date.now() - 86400000 * 2,
  },
  {
    id: 'chk-5',
    template_id: 'tmpl-2',
    template: { name: 'ETH 网格交易检查' },
    answers: [
      { item_id: 'c1', type: 'check', label: 'API 连接正常', checked: true },
      { item_id: 'c2', type: 'check', label: '网格参数有效', checked: true },
      { item_id: 's1', type: 'score', label: '市场情绪评分', checked: true, score_value: 32 },
    ],
    status: 'failed',
    score: 32,
    checked_at: Date.now() - 86400000 * 5,
    created_at: Date.now() - 86400000 * 5,
  },
]
