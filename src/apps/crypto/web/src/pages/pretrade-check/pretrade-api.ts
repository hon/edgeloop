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
  title?: string
  description: string
  categoryId?: string
  weight?: number
  required?: boolean
  options?: ScoreOption[]
  veto?: { trigger_values: number[] }
  factorId?: string
}

/** 分类定义（与 _temp/crypto-checklist.jsonc 对齐） */
export interface CategoryDef {
  id: string
  label: string
  weight: number
}

/** 建议文案（与 _temp/crypto-checklist.jsonc 对齐） */
export interface StatusItem {
  type: string       // 'error' | 'warning' | 'info' | 'success'
  threshold: number  // 触发分值阈值
  text: string       // 建议描述
  rank: string       // 等级 C / B / A / A+
}

/** 检查模版 */
export interface PretradeTemplate {
  id: string
  name: string
  strategy_id?: string
  strategy_name?: string
  description: string
  items: CheckItem[]
  status: StatusItem[]
  categories: CategoryDef[]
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

/** 完整 status 信息（含 rank/text 等展示数据） */
export interface StatusMeta {
  type: string
  rank: string
  text: string
}

/** 检查记录 */
export interface PretradeCheck {
  id: string
  template_id: string
  template_name: string
  instrument_id?: string | null
  instrument_name: string
  /** 模板快照（template.items, template.status 等） */
  template: { items?: CheckItem[]; status?: StatusItem[]; name?: string; [key: string]: unknown }
  /** 用户作答 */
  answers: CheckResultItem[] | Record<string, unknown>
  status: string
  /** 完整 status 对象 { type, rank, text } */
  status_meta?: StatusMeta
  score?: number
  note?: string
  checked_at: number
  created_at: number
  /** 允许索引访问（grid-engine TableView 需要 Record<string, unknown>） */
  [key: string]: unknown
}

import { authHeaders } from '../../auth/token'

const BASE = '/api/pretrade'

/** 策略（下拉选择用） */
export interface StrategyOption {
  strategy_id: string
  name: string
}

/** 标的搜索结果项 */
export interface InstrumentItem {
  id: string
  exchange: string
  symbol: string
  name: string
  market_type: string
  instrument_type: string
}

// ─── 标的搜索 ───

export async function fetchInstruments(q: string): Promise<InstrumentItem[]> {
  const res = await fetch(`/api/instruments/search?q=${encodeURIComponent(q)}`, { headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`搜索失败: ${res.status}`)
  return res.json()
}

// ─── 策略查询 ───

export async function fetchStrategies(): Promise<StrategyOption[]> {
  const res = await fetch('/api/strategies', { headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

// ─── Template API ───

export async function fetchTemplates(): Promise<PretradeTemplate[]> {
  const res = await fetch(`${BASE}/templates`, { headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

export async function fetchTemplate(id: string): Promise<PretradeTemplate> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`, { headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

export async function createTemplate(data: Omit<PretradeTemplate, 'id' | 'created_at' | 'updated_at'>): Promise<PretradeTemplate> {
  const res = await fetch(`${BASE}/templates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`创建失败: ${res.status}`)
  return res.json()
}

export async function updateTemplate(id: string, data: Partial<PretradeTemplate>): Promise<PretradeTemplate> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`更新失败: ${res.status}`)
  return res.json()
}

export async function deleteTemplate(id: string): Promise<void> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`删除失败: ${res.status}`)
}

// ─── Check API ───

// PostgreSQL 的 ::bigint 在 JSON 中为字符串，转回 number
function normalizeTimestamps(c: PretradeCheck): PretradeCheck {
  if (typeof c.checked_at === 'string') c.checked_at = Number(c.checked_at)
  if (typeof c.created_at === 'string') c.created_at = Number(c.created_at)
  return c
}

export async function fetchChecks(): Promise<PretradeCheck[]> {
  try {
    const res = await fetch(`${BASE}/checks`, { headers: { ...authHeaders() } })
    if (!res.ok) throw new Error(`请求失败: ${res.status}`)
    const data: PretradeCheck[] = await res.json()
    data.forEach(normalizeTimestamps)
    return data.length > 0 ? data : MOCK_CHECKS
  } catch {
    return MOCK_CHECKS
  }
}

export async function fetchCheck(id: string): Promise<PretradeCheck> {
  const res = await fetch(`${BASE}/checks/${encodeURIComponent(id)}`, { headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return normalizeTimestamps(await res.json())
}

/** 创建检查记录 */
export async function createCheck(data: {
  template_id: string
  instrument_id?: string | null
  answers: CheckResultItem[]
  score?: number
  status: string
  status_meta?: StatusMeta
  note?: string
}): Promise<PretradeCheck> {
  const res = await fetch(`${BASE}/checks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`创建失败: ${res.status}`)
  return normalizeTimestamps(await res.json())
}

/** 删除检查记录 */
export async function deleteCheck(id: string): Promise<void> {
  const res = await fetch(`${BASE}/checks/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { ...authHeaders() } })
  if (!res.ok) throw new Error(`删除失败: ${res.status}`)
}

/** 更新检查记录 */
export async function updateCheck(id: string, data: {
  answers: CheckResultItem[]
  score?: number
  status: string
  status_meta?: StatusMeta
  note?: string
}): Promise<PretradeCheck> {
  const res = await fetch(`${BASE}/checks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`更新失败: ${res.status}`)
  return normalizeTimestamps(await res.json())
}

// ─── Mock 数据（开发阶段使用） ───

export const MOCK_TEMPLATES: PretradeTemplate[] = [
  {
    id: 'tmpl-1',
    name: 'BTC 永续开仓检查',
    description: 'BTC 永续合约开仓前的标准检查模版',
    categories: [
      { id: 'funds', label: '资金安全', weight: 30 },
      { id: 'market', label: '市场条件', weight: 25 },
      { id: 'position', label: '持仓检查', weight: 25 },
      { id: 'tech', label: '技术分析', weight: 20 },
    ],
    status: [
      { type: 'success', threshold: 80, text: '所有条件均达标，趋势强劲', rank: 'A+' },
      { type: 'warning', threshold: 60, text: '多数条件满足，注意风险', rank: 'B' },
      { type: 'error', threshold: 0, text: '多项条件不达标，建议观望', rank: 'C' },
    ],
    items: [
      { id: 'c1', type: 'check', title: '资金检查', label: '账户余额充足', weight: 30, description: '账户 USDT 余额是否足够开仓', categoryId: 'funds', required: true },
      { id: 'c2', type: 'check', title: '流动性检查', label: '市场深度正常', weight: 25, description: '买卖盘口深度是否充足', categoryId: 'market' },
      { id: 'c3', type: 'check', title: '仓位检查', label: '当前无持仓', weight: 25, description: '同一方向的仓位是否已平', categoryId: 'position', required: true },
      { id: 's1', type: 'score', title: '趋势分析', label: '趋势强度评分', weight: 15, description: '多周期趋势一致性评估', categoryId: 'tech', options: [{ label: '强', value: 100 }, { label: '中', value: 60 }, { label: '弱', value: 20 }] },
      { id: 's2', type: 'score', title: '波动率分析', label: '波动率风险评分', weight: 10, description: '当前波动率水平评估', categoryId: 'tech', options: [{ label: '低波动', value: 80 }, { label: '中波动', value: 50, default: true }, { label: '高波动', value: 20 }] },
    ],
    created_at: Date.now() - 86400000 * 7,
    updated_at: Date.now() - 86400000,
  },
  {
    id: 'tmpl-2',
    name: 'ETH 网格交易检查',
    description: 'ETH 网格交易启动前的检查模版',
    categories: [
      { id: 'infra', label: '基础设施', weight: 40 },
      { id: 'params', label: '策略参数', weight: 35 },
      { id: 'market', label: '市场分析', weight: 25 },
    ],
    status: [
      { type: 'info', threshold: 70, text: '条件充分，可启动网格', rank: 'A' },
      { type: 'warning', threshold: 0, text: '部分条件不满足，建议检查', rank: 'B' },
    ],
    items: [
      { id: 'c1', type: 'check', title: '连接检查', label: 'API 连接正常', weight: 40, description: '交易所 API 连接状态', categoryId: 'infra', required: true },
      { id: 'c2', type: 'check', title: '参数检查', label: '网格参数有效', weight: 35, description: '上下限、网格数量是否合理', categoryId: 'params' },
      { id: 's1', type: 'score', title: '情绪分析', label: '市场情绪评分', weight: 25, description: '社交媒体情绪分析', categoryId: 'market', options: [{ label: '积极', value: 100 }, { label: '中性', value: 50, default: true }, { label: '消极', value: 0 }] },
    ],
    created_at: Date.now() - 86400000 * 3,
    updated_at: Date.now() - 86400000,
  },
]

export const MOCK_CHECKS: PretradeCheck[] = [
  {
    id: 'chk-1',
    template_id: 'tmpl-1',
    template_name: 'BTC 永续开仓检查',
    instrument_name: '',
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
    template_name: 'BTC 永续开仓检查',
    instrument_name: '',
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
    template_name: 'ETH 网格交易检查',
    instrument_name: '',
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
    template_name: 'BTC 永续开仓检查',
    instrument_name: '',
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
    template_name: 'ETH 网格交易检查',
    instrument_name: '',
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
