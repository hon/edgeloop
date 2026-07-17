# Tasks — dynamic-trade-summary-phase-b（前端 + 真实数据联调）

> 全部代码置于 `src/apps/crypto/web/src/pages/summary/`（新）与 `src/apps/crypto/web/src/pages/trading-{journal,ledger}/`（改数据源）。
> 仿 `pretrade-check/` 孪生范式；UI 严格遵循 DESIGN.md（tokens.css 变量）。
> vite.config.ts 已有通配 `/api` 代理（第 45 行），`/api/summary/*` 自动覆盖，无需改代理。
> 每步含完整代码骨架与验证命令。执行顺序即下方编号。

---

## 1. [ ] 创建 `summary-api.ts`（API 封装 + 类型）

**上下文**：仿 `pretrade-api.ts`。封装 `/api/summary/*` 调用 + round-trips 获取 + 类型定义。

**完整代码** — `src/apps/crypto/web/src/pages/summary/summary-api.ts`：

```typescript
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

/** 将后端 round_trips 行归一化为前端 RoundTrip（net_pnl 转 number） */
export function normalizeRoundTrip(r: Record<string, unknown>): RoundTrip {
  return {
    ...r,
    net_pnl: toNumber(r.net_pnl),
    side: (r.side as 'long' | 'short') ?? 'long',
    status: (r.status as 'open' | 'closed') ?? 'closed',
  } as RoundTrip
}

// ─── 模板 API ───
export async function fetchTemplates(): Promise<SummaryTemplate[]> {
  const res = await fetch(`${BASE}/templates`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

export async function fetchTemplate(id: string): Promise<SummaryTemplate> {
  const res = await fetch(`${BASE}/templates/${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

export async function createTemplate(data: Pick<SummaryTemplate, 'name' | 'description' | 'strategy_id' | 'fields'>): Promise<SummaryTemplate> {
  const res = await fetch(`${BASE}/templates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`创建失败: ${res.status}`)
  return res.json()
}

export async function updateTemplate(id: string, data: Partial<Pick<SummaryTemplate, 'name' | 'description' | 'strategy_id' | 'fields'>>): Promise<SummaryTemplate> {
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

// ─── RoundTrip API ───
export async function fetchRoundTrips(): Promise<RoundTrip[]> {
  const res = await fetch(`${BASE}/round-trips`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  const rows = await res.json() as Record<string, unknown>[]
  return rows.map(normalizeRoundTrip)
}

// ─── 总结 API ───
export async function fetchSummaries(): Promise<SummaryRecord[]> {
  const res = await fetch(`${BASE}`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

export async function fetchSummary(id: string): Promise<SummaryRecord> {
  const res = await fetch(`${BASE}/${encodeURIComponent(id)}`)
  if (!res.ok) throw new Error(`请求失败: ${res.status}`)
  return res.json()
}

export async function createSummary(data: { round_trip_id: string; template_id?: string; answers: Record<string, unknown> }): Promise<SummaryRecord> {
  const res = await fetch(`${BASE}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`创建失败: ${res.status}`)
  return res.json()
}

export async function updateSummary(id: string, data: { template_id?: string | null; answers?: Record<string, unknown> }): Promise<SummaryRecord> {
  const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`更新失败: ${res.status}`)
  return res.json()
}

export async function deleteSummary(id: string): Promise<void> {
  const res = await fetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`删除失败: ${res.status}`)
}
```

**验证方法**：
```bash
pnpm --filter @hon/edgeloop/crypto-ui exec tsc --noEmit 2>&1 | grep "pages/summary/summary-api" | head
```
应无该路径类型错误。
```

---

## 2. [ ] 创建 `fieldTypeRegistry.ts`（前端 7 种类型 → 组件绑定）

**上下文**：§4 设计决策 D2。绑定展示/编辑组件（shadcn/ui），与后端平行。导出 `FIELD_TYPES` / `getFieldEditor` / `getFieldViewer`。

**完整代码** — `src/apps/crypto/web/src/pages/summary/fieldTypeRegistry.ts`：

> 注：`crypto/web` 的 `components/ui/` 仅含 `command.tsx` / `toggle-group.tsx`，无 `input`/`slider`/`badge`。为不引入不存在的依赖，编辑/展示组件统一用**原生元素 + Tailwind + tokens.css 变量**（与 `pretrade-check` 范式一致：原生 `<select>`、原生 `<input>`）。

```typescript
import type { ComponentType } from 'react'
import type { FieldType, SummaryFieldDef } from './summary-api'

/** 编辑组件 props 契约 */
export interface FieldEditorProps {
  field: SummaryFieldDef
  value: unknown
  onChange: (value: unknown) => void
}

/** 展示组件 props 契约 */
export interface FieldViewerProps {
  field: SummaryFieldDef
  value: unknown
}

/** 单类型注册项 */
interface FieldTypeRegistration {
  label: string
  Editor: ComponentType<FieldEditorProps>
  Viewer: ComponentType<FieldViewerProps>
}

const inputCls =
  'w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[var(--brand)] focus:shadow-[0_0_0_2px_var(--brand)/0.3] transition-all'

// ── text ──
const TextEditor: ComponentType<FieldEditorProps> = ({ field, value, onChange }) => (
  <input
    className={inputCls}
    value={(value as string) ?? ''}
    placeholder={field.label}
    onChange={(e) => onChange(e.target.value)}
  />
)
const TextViewer: ComponentType<FieldViewerProps> = ({ value }) => (
  <span className="text-sm">{String(value ?? '—')}</span>
)

// ── number ──
const NumberEditor: ComponentType<FieldEditorProps> = ({ value, onChange }) => (
  <input type="number" className={inputCls}
    value={value === undefined || value === null ? '' : String(value)}
    onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />
)
const NumberViewer: ComponentType<FieldViewerProps> = ({ value }) => (
  <span className="text-sm font-mono tabular-nums">{value ?? '—'}</span>
)

// ── select ──
const SelectEditor: ComponentType<FieldEditorProps> = ({ field, value, onChange }) => (
  <select className={inputCls} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
    <option value="">请选择</option>
    {field.options?.map((o) => (
      <option key={String(o.value)} value={String(o.value)}>{o.label}</option>
    ))}
  </select>
)
const SelectViewer: ComponentType<FieldViewerProps> = ({ field, value }) => {
  const opt = field.options?.find((o) => String(o.value) === String(value))
  return <span className="text-sm">{opt?.label ?? String(value ?? '—')}</span>
}

// ── score ──
const ScoreEditor: ComponentType<FieldEditorProps> = ({ value, onChange }) => (
  <div className="flex items-center gap-3">
    <input type="range" min={0} max={100} step={1} value={Number(value) || 0}
      onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-[var(--brand)]" />
    <span className="text-sm font-mono tabular-nums w-10 text-right">{Number(value) || 0}</span>
  </div>
)
const ScoreViewer: ComponentType<FieldViewerProps> = ({ value }) => (
  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono bg-[var(--surface-alt)] text-[var(--muted)] border border-[var(--border)]">{Number(value) || 0}/100</span>
)

// ── tags ──
const TagsEditor: ComponentType<FieldEditorProps> = ({ value, onChange }) => {
  const tags = Array.isArray(value) ? (value as string[]) : []
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t, i) => (
        <button key={i} type="button" onClick={() => onChange(tags.filter((_, j) => j !== i))}
          className="px-2 py-0.5 rounded text-xs bg-[var(--surface-alt)] text-[var(--muted)] border border-[var(--border)] hover:text-[var(--foreground)] cursor-pointer">{t} ×</button>
      ))}
      <input className="w-32 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[var(--brand)]"
        placeholder="输入后回车"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLInputElement).value.trim()) {
            const v = (e.target as HTMLInputElement).value.trim()
            onChange([...tags, v])
            ;(e.target as HTMLInputElement).value = ''
          }
        }} />
    </div>
  )
}
const TagsViewer: ComponentType<FieldViewerProps> = ({ value }) => (
  <div className="flex flex-wrap gap-1">
    {(Array.isArray(value) ? (value as string[]) : []).map((t, i) => (
      <span key={i} className="px-2 py-0.5 rounded text-xs bg-[var(--surface-alt)] text-[var(--muted)] border border-[var(--border)]">{t}</span>
    ))}
  </div>
)

// ── date ──
const DateEditor: ComponentType<FieldEditorProps> = ({ value, onChange }) => (
  <input type="date" className={inputCls}
    value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
)
const DateViewer: ComponentType<FieldViewerProps> = ({ value }) => (
  <span className="text-sm font-mono">{String(value ?? '—')}</span>
)

// ── multi-select ──
const MultiSelectEditor: ComponentType<FieldEditorProps> = ({ field, value, onChange }) => {
  const selected = Array.isArray(value) ? (value as string[]) : []
  const toggle = (v: string) => onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v])
  return (
    <div className="flex flex-wrap gap-1.5">
      {field.options?.map((o) => {
        const on = selected.includes(String(o.value))
        return (
          <button key={String(o.value)} type="button" onClick={() => toggle(String(o.value))}
            className={`px-3 py-1.5 rounded-md text-xs transition-all cursor-pointer select-none ${on ? 'bg-[var(--brand)/0.1] text-[var(--brand)] border border-[var(--brand)/0.3]' : 'bg-[var(--surface-alt)] text-[var(--muted)] border border-transparent hover:border-[var(--border)]'}`}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
const MultiSelectViewer: ComponentType<FieldViewerProps> = ({ field, value }) => (
  <div className="flex flex-wrap gap-1">
    {(Array.isArray(value) ? (value as string[]) : []).map((v, i) => {
      const opt = field.options?.find((o) => String(o.value) === String(v))
      return <span key={i} className="px-2 py-0.5 rounded text-xs bg-[var(--surface-alt)] text-[var(--muted)] border border-[var(--border)]">{opt?.label ?? v}</span>
    })}
  </div>
)

const registry = new Map<FieldType, FieldTypeRegistration>([
  ['text', { label: '文本', Editor: TextEditor, Viewer: TextViewer }],
  ['number', { label: '数字', Editor: NumberEditor, Viewer: NumberViewer }],
  ['select', { label: '单选', Editor: SelectEditor, Viewer: SelectViewer }],
  ['score', { label: '评分', Editor: ScoreEditor, Viewer: ScoreViewer }],
  ['tags', { label: '标签', Editor: TagsEditor, Viewer: TagsViewer }],
  ['date', { label: '日期', Editor: DateEditor, Viewer: DateViewer }],
  ['multi-select', { label: '多选', Editor: MultiSelectEditor, Viewer: MultiSelectViewer }],
])

/** 所有可用类型（供模板编辑器下拉） */
export const FIELD_TYPES: Array<{ value: FieldType; label: string }> =
  (Array.from(registry.entries())).map(([value, r]) => ({ value, label: r.label }))

/** 取编辑组件 */
export function getFieldEditor(type: FieldType): ComponentType<FieldEditorProps> {
  return registry.get(type)?.Editor ?? TextEditor
}

/** 取展示组件 */
export function getFieldViewer(type: FieldType): ComponentType<FieldViewerProps> {
  return registry.get(type)?.Viewer ?? TextViewer
}

/** 扩展第 8 种类型（开闭原则） */
export function registerFieldType(type: FieldType, reg: FieldTypeRegistration): void {
  registry.set(type, reg)
}
```

**验证方法**：
```bash
pnpm --filter @hon/edgeloop/crypto-ui exec tsc --noEmit 2>&1 | grep "fieldTypeRegistry" | head
```
应无该路径类型错误。
```

---

## 3. [ ] 创建 `SummaryTemplateListPage.tsx`（模板列表）

**上下文**：仿 `PretradeTemplateListPage`。列表展示 + 新建/编辑/删除入口。

**完整代码骨架** — `src/apps/crypto/web/src/pages/summary/SummaryTemplateListPage.tsx`：
（列表用 grid-engine `TableView` 或简单 `map` 卡片。为控制复杂度，用卡片列表 + Link 跳转，仿 pretrade 列表页结构。）

```tsx
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchTemplates, deleteTemplate, type SummaryTemplate } from './summary-api'

const SummaryTemplateListPage = () => {
  const [templates, setTemplates] = useState<SummaryTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchTemplates().then(setTemplates).catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [])

  const handleDelete = async (id: string) => {
    if (!confirm('确认删除该模板？')) return
    await deleteTemplate(id)
    setTemplates((prev) => prev.filter((t) => t.id !== id))
  }

  if (loading) return <div className="app"><main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main></div>

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center justify-between w-full">
          <h1>总结模板</h1>
          <Link to="/summary/templates/create" className="px-4 py-2 rounded bg-[var(--brand)] text-white text-sm font-medium no-underline hover:opacity-90 transition-opacity">新建模板</Link>
        </div>
      </header>
      <main className="app-main">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)] mb-3">{error}</p>}
        {templates.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)]">暂无模板，点击右上角新建</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {templates.map((t) => (
              <div key={t.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-[var(--foreground)]">{t.name}</div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">{t.fields.length} 个字段 · {t.description || '无描述'}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/summary/templates/${t.id}/edit`} className="px-3 py-1.5 rounded text-xs bg-[var(--surface-alt)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--brand)] no-underline">编辑</Link>
                  <button onClick={() => handleDelete(t.id)} className="px-3 py-1.5 rounded text-xs bg-[oklch(0.55_0.23_25/0.1)] text-[oklch(0.55_0.23_25)] border border-[oklch(0.55_0.23_25/0.3)] hover:bg-[oklch(0.55_0.23_25/0.15)] cursor-pointer">删除</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
export default SummaryTemplateListPage
```

**验证方法**：tsc 无类型错误 + 手动路由可达（dev server）。
```

---

## 4. [ ] 创建 `SummaryTemplateEditorPage.tsx`（模板编辑器 + 实时预览）

**上下文**：§4 D3。维护 `fields: SummaryFieldDef[]`，动态增删字段，右侧实时预览编辑组件。必填校验（label 空则禁用提交）。

**完整代码骨架** — `src/apps/crypto/web/src/pages/summary/SummaryTemplateEditorPage.tsx`：
（核心逻辑：state `fields` + `name` + `description`；`addField` 推一条默认 `{id: crypto.randomUUID(), type:'text', label:'', required:false}`；`updateField` 改单项；`removeField` 删；右侧 `fields.map(f => { const Editor = getFieldEditor(f.type); return <Editor field={f} value={defaultValue} onChange={()=>{}} /> })` 预览。提交 `createTemplate` / `updateTemplate`。）

```tsx
import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { fetchTemplate, createTemplate, updateTemplate, type SummaryTemplate, type SummaryFieldDef, type FieldType } from './summary-api'
import { FIELD_TYPES, getFieldEditor } from './fieldTypeRegistry'

const defaultValueFor = (type: FieldType): unknown =>
  type === 'tags' || type === 'multi-select' ? [] : type === 'number' || type === 'score' ? 0 : ''

const SummaryTemplateEditorPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = !!id
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [fields, setFields] = useState<SummaryFieldDef[]>([])
  const [loading, setLoading] = useState(isEdit)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isEdit && id) {
      fetchTemplate(id).then((t) => {
        setName(t.name); setDescription(t.description ?? ''); setFields(t.fields)
      }).catch((e) => setError(e.message)).finally(() => setLoading(false))
    }
  }, [id, isEdit])

  const addField = useCallback(() => {
    setFields((prev) => [...prev, { id: crypto.randomUUID(), type: 'text', label: '', required: false }])
  }, [])
  const updateField = useCallback((fid: string, patch: Partial<SummaryFieldDef>) => {
    setFields((prev) => prev.map((f) => f.id === fid ? { ...f, ...patch } : f))
  }, [])
  const removeField = useCallback((fid: string) => {
    setFields((prev) => prev.filter((f) => f.id !== fid))
  }, [])

  const invalid = !name.trim() || fields.some((f) => !f.label.trim())
  const handleSave = async () => {
    if (invalid) { setError('模板名与每个字段 label 均为必填'); return }
    setError(null); setSubmitting(true)
    try {
      const payload = { name: name.trim(), description: description.trim() || null, fields }
      if (isEdit && id) await updateTemplate(id, payload)
      else await createTemplate(payload)
      navigate('/summary/templates')
    } catch (e) { setError(e instanceof Error ? e.message : '保存失败') }
    finally { setSubmitting(false) }
  }

  if (loading) return <div className="app"><main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main></div>

  return (
    <div className="app">
      <header className="app-header"><h1>{isEdit ? '编辑模板' : '新建模板'}</h1></header>
      <main className="app-main grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 左：编辑区 */}
        <div className="space-y-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="模板名称 *"
            className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[var(--brand)] focus:shadow-[0_0_0_2px_var(--brand)/0.3]" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="描述（可选）"
            className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[var(--brand)]" />
          {fields.map((f) => (
            <div key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2">
              <div className="flex gap-2">
                <input value={f.label} onChange={(e) => updateField(f.id, { label: e.target.value })} placeholder="字段名 *"
                  className="flex-1 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[var(--brand)]" />
                <select value={f.type} onChange={(e) => updateField(f.id, { type: e.target.value as FieldType })}
                  className="px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm">
                  {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <button onClick={() => removeField(f.id)} className="px-2 py-1.5 rounded text-xs text-[oklch(0.55_0.23_25)] border border-[oklch(0.55_0.23_25/0.3)] hover:bg-[oklch(0.55_0.23_25/0.1)] cursor-pointer">删</button>
              </div>
              {(f.type === 'select' || f.type === 'multi-select') && (
                <input value={(f.options ?? []).map((o) => `${o.label}:${o.value}`).join(', ')} placeholder="选项 label:value 逗号分隔"
                  onChange={(e) => updateField(f.id, { options: e.target.value.split(',').map((s) => { const [l, v] = s.split(':'); return { label: l.trim(), value: v?.trim() ?? l.trim() } }) })}
                  className="w-full px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm" />
              )}
              <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <input type="checkbox" checked={!!f.required} onChange={(e) => updateField(f.id, { required: e.target.checked })} />
                必填
              </label>
            </div>
          ))}
          <button onClick={addField} className="w-full px-3 py-2 rounded border border-dashed border-[var(--border)] text-sm text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer">+ 添加字段</button>
        </div>
        {/* 右：实时预览 */}
        <div className="space-y-3">
          <div className="text-xs text-[var(--muted)] uppercase tracking-[0.05em] font-semibold">实时预览</div>
          {fields.length === 0 ? <p className="text-sm text-[var(--muted)]">添加字段后在此预览</p> :
            fields.map((f) => {
              const Editor = getFieldEditor(f.type)
              return (
                <div key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="text-sm font-medium mb-2">{f.label || '（未命名字段）'}{f.required && <span className="text-[oklch(0.55_0.23_25)] ml-1">*</span>}</div>
                  <Editor field={f} value={defaultValueFor(f.type)} onChange={() => {}} />
                </div>
              )
            })}
        </div>
      </main>
      <footer className="app-footer">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>}
        <div className="flex gap-3">
          <button onClick={handleSave} disabled={submitting || invalid}
            className="px-5 py-2 rounded bg-[var(--brand)] text-white text-sm font-medium disabled:opacity-50 hover:opacity-90 cursor-pointer">{submitting ? '保存中...' : '保存模板'}</button>
          <Link to="/summary/templates" className="px-5 py-2 rounded text-sm text-[var(--muted)] hover:text-[var(--foreground)] no-underline">取消</Link>
        </div>
      </footer>
    </div>
  )
}
export default SummaryTemplateEditorPage
```

**验证方法**：tsc 无类型错误；dev server 手动验证增删字段 + 预览同步。
```

---

## 5. [ ] 创建 `RoundTripSummaryFormPage.tsx`（写总结）

**上下文**：§4 D4。选 RoundTrip + 选模板 + 按字段作答 + 提交（upsert）。

**完整代码骨架** — `src/apps/crypto/web/src/pages/summary/RoundTripSummaryFormPage.tsx`：
（核心：state `roundTrips` / `templates` / `selectedRtId` / `selectedTplId` / `templateDetail` / `answers: Record<string, unknown>`。选模板后 `fetchTemplate` 取 fields，按 `getFieldEditor` 渲染作答。提交 `createSummary({round_trip_id, template_id, answers})`，重复提交走 upsert（POST 同 round_trip_id 后端 409? → Phase A 用 ON CONFLICT upsert 返回 201，覆盖）。编辑模式 `fetchSummary` 预填。）

```tsx
import { useEffect, useState, useMemo, useCallback } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import {
  fetchRoundTrips, fetchTemplates, fetchTemplate, createSummary, fetchSummary,
  type RoundTrip, type SummaryTemplate, type SummaryFieldDef,
} from './summary-api'
import { getFieldEditor } from './fieldTypeRegistry'

const defaultValueFor = (type: string): unknown =>
  type === 'tags' || type === 'multi-select' ? [] : type === 'number' || type === 'score' ? 0 : ''

const RoundTripSummaryFormPage = () => {
  const [params] = useSearchParams()
  const editSummaryId = params.get('summaryId')
  const navigate = useNavigate()

  const [roundTrips, setRoundTrips] = useState<RoundTrip[]>([])
  const [templates, setTemplates] = useState<SummaryTemplate[]>([])
  const [selectedRtId, setSelectedRtId] = useState('')
  const [selectedTplId, setSelectedTplId] = useState('')
  const [templateDetail, setTemplateDetail] = useState<SummaryTemplate | null>(null)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([fetchRoundTrips().catch(() => []), fetchTemplates().catch(() => [])])
      .then(([rts, tmpls]) => {
        setRoundTrips(rts); setTemplates(tmpls)
        if (editSummaryId) {
          return fetchSummary(editSummaryId).then((s) => {
            setSelectedRtId(s.round_trip_id)
            setSelectedTplId(s.template_id ?? '')
            setAnswers(s.answers ?? {})
          }).catch(() => {})
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [editSummaryId])

  useEffect(() => {
    if (selectedTplId && !editSummaryId) {
      setTemplateDetail(null); setAnswers({})
      fetchTemplate(selectedTplId).then((t) => {
        setTemplateDetail(t)
        const init: Record<string, unknown> = {}
        for (const f of t.fields) init[f.id] = defaultValueFor(f.type)
        setAnswers(init)
      }).catch(() => setError('加载模板失败'))
    }
  }, [selectedTplId, editSummaryId])

  const setAnswer = useCallback((fid: string, v: unknown) => {
    setAnswers((prev) => ({ ...prev, [fid]: v }))
  }, [])

  const incomplete = useMemo(() => {
    if (!templateDetail) return []
    return templateDetail.fields.filter((f) => f.required && (answers[f.id] == null || answers[f.id] === '' || (Array.isArray(answers[f.id]) && (answers[f.id] as unknown[]).length === 0)))
  }, [templateDetail, answers])

  const handleSave = async () => {
    if (!selectedRtId) { setError('请选择一笔交易'); return }
    if (!selectedTplId) { setError('请选择模板'); return }
    if (incomplete.length > 0) { setError(`请完成必填项: ${incomplete.map((f) => f.label).join('、')}`); return }
    setError(null); setSubmitting(true)
    try {
      await createSummary({ round_trip_id: selectedRtId, template_id: selectedTplId, answers })
      navigate('/summary')
    } catch (e) { setError(e instanceof Error ? e.message : '保存失败') }
    finally { setSubmitting(false) }
  }

  if (loading) return <div className="app"><main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main></div>

  return (
    <div className="app">
      <header className="app-header"><h1>写总结</h1></header>
      <main className="app-main space-y-3">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>}
        {roundTrips.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center"><p className="text-[var(--muted)]">暂无已结算交易（RoundTrip）</p></div>
        ) : (
          <>
            <div className="rounded-lg bg-[var(--surface)] p-4">
              <label className="text-sm font-medium block mb-2">选择交易 <span className="text-[oklch(0.55_0.23_25)]">*</span></label>
              <select value={selectedRtId} onChange={(e) => setSelectedRtId(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[var(--brand)]">
                <option value="">请选择</option>
                {roundTrips.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.symbol || rt.instrument_name} · {rt.side === 'long' ? '多' : '空'} · PnL {rt.net_pnl ?? '—'}
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded-lg bg-[var(--surface)] p-4">
              <label className="text-sm font-medium block mb-2">选择模板 <span className="text-[oklch(0.55_0.23_25)]">*</span></label>
              <select value={selectedTplId} onChange={(e) => setSelectedTplId(e.target.value)}
                className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[var(--brand)]">
                <option value="">请选择</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            {templateDetail && templateDetail.fields.map((f: SummaryFieldDef) => {
              const Editor = getFieldEditor(f.type)
              return (
                <div key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
                  <div className="text-sm font-medium mb-2">{f.label}{f.required && <span className="text-[oklch(0.55_0.23_25)] ml-1">*</span>}</div>
                  <Editor field={f} value={answers[f.id]} onChange={(v) => setAnswer(f.id, v)} />
                </div>
              )
            })}
            <div className="flex gap-3 pb-6">
              <button onClick={handleSave} disabled={submitting}
                className="px-5 py-2 rounded bg-[var(--brand)] text-white text-sm font-medium disabled:opacity-50 hover:opacity-90 cursor-pointer">{submitting ? '保存中...' : '保存总结'}</button>
              <Link to="/summary" className="px-5 py-2 rounded text-sm text-[var(--muted)] hover:text-[var(--foreground)] no-underline">取消</Link>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
export default RoundTripSummaryFormPage
```

**验证方法**：tsc 无类型错误；dev server 手动走通选 RT + 模板 + 作答 + 提交。
```

---

## 6. [ ] 创建 `SummaryListPage.tsx` + `SummaryDetailPage.tsx`（历史查看）

**上下文**：§4 D5。列表调用 `fetchSummaries`；详情优先 `template_snapshot.fields` 防漂移，无快照回退 `fetchTemplate`。

**完整代码骨架**：
`SummaryListPage.tsx`：列表卡片（模板名 + RoundTrip symbol + 提交时间），Link 到 `/summary/:id` 与 `/summary/write?summaryId=:id` 编辑。
`SummaryDetailPage.tsx`：
```tsx
// 核心：取 summary.template_snapshot 作为 fields（防漂移）；无 snapshot 则 fetchTemplate(template_id).fields
const fields = (summary.template_snapshot as SummaryFieldDef[]) ?? (await fetchTemplate(summary.template_id!).then(t => t.fields))
// 渲染 fields.map(f => { const Viewer = getFieldViewer(f.type); return <Viewer field={f} value={summary.answers[f.id]} /> })
```

**验证方法**：tsc 无类型错误；dev server 验证详情按快照展示（改模板后旧总结不受影响）。
```

---

## 7. [ ] 注册路由 — 修改 `RoutesConfig.tsx`

**上下文**：仿 `pretrade-check` 路由注册。

**改动** — 编辑 `src/apps/crypto/web/src/RoutesConfig.tsx`：
在 import 区增加：
```tsx
import SummaryTemplateListPage from './pages/summary/SummaryTemplateListPage'
import SummaryTemplateEditorPage from './pages/summary/SummaryTemplateEditorPage'
import RoundTripSummaryFormPage from './pages/summary/RoundTripSummaryFormPage'
import SummaryListPage from './pages/summary/SummaryListPage'
import SummaryDetailPage from './pages/summary/SummaryDetailPage'
```
在 `<Route>` 列表增加：
```tsx
<Route path="/summary/templates" element={<SummaryTemplateListPage />} />
<Route path="/summary/templates/create" element={<SummaryTemplateEditorPage />} />
<Route path="/summary/templates/:id/edit" element={<SummaryTemplateEditorPage />} />
<Route path="/summary/write" element={<RoundTripSummaryFormPage />} />
<Route path="/summary" element={<SummaryListPage />} />
<Route path="/summary/:id" element={<SummaryDetailPage />} />
```

**验证方法**：tsc 无类型错误；dev server 路由可达。
```

---

## 8. [ ] 交易日志 ledger 页数据源替换（核心 mock 替换）

**上下文**：设计文档 §9"替换 crypto/web 当前 TradeRecord mock"。`trading-ledger` 用 `mockTradeData`（纯 mock，无真实路径），直接替换为 `fetchRoundTrips()`。

**改动** — 编辑 `src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx`：
1. import 增加：`import { fetchRoundTrips, normalizeRoundTrip, type RoundTrip } from '../summary/summary-api'`
2. 将原 `mockTradeData` 映射为 `TradeRecord[]` 的 adapter（保留 `TradeRecord` 类型，仅减少使用面）：
```typescript
function roundTripToTradeRecord(rt: RoundTrip): TradeRecord {
  const exit = new Date(rt.exit_time)
  const entry = new Date(rt.entry_time)
  const fmt = (d: Date) => ({ date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 19) })
  const e = fmt(entry); const x = fmt(exit)
  return {
    date: e.date, time: e.time, exitDate: x.date, exitTime: x.time,
    symbol: rt.symbol || rt.instrument_name || rt.instrument_id,
    name: rt.instrument_name || rt.symbol || rt.instrument_id,
    side: rt.side === 'long' ? '买入开多' : '卖出开空',
    price: 0, qty: 0, amount: 0, fee: 0,
    pnl: rt.net_pnl ?? 0, status: 'closed',
    exchange: rt.exchange || '—',
  }
}
```
3. 数据获取：`useEffect` 中 `fetchRoundTrips().then(rts => setRows(rts.map(roundTripToTradeRecord))).catch(() => setRows([]))`（失败回退空，不崩溃；不回退 mock 以免误导）。

**验证方法**：tsc 无类型错误；dev server ledger 页显示真实 round-trips（无数据时空态）。
```

---

## 9. [ ] 交易日志 journal 看板数据源真实化（从 round-trips 派生）

**上下文**：`trading-journal` 看板用 `mockDashboardStats`（纯 mock）。Phase B 将其改为从 `fetchRoundTrips()` 派生统计，保留 `mockDashboardStats` 作 fallback。

**改动** — 编辑 `src/apps/crypto/web/src/pages/trading-journal/TradingJournalPage.tsx`：
1. import `fetchRoundTrips` from `'../summary/summary-api'`
2. 新增 `deriveStats(rts: RoundTrip[]): DashboardStats`：
   - `totalPnL` = Σ net_pnl
   - `distribution` = 按 symbol 分组 pnl 求和
   - `topHoldings` = pnl TOP3
   - `pnlCharts` = 按 exit_time 按日聚合 cumulative
   - `metrics` = 简化为 [{label:'累计盈亏', value: fmt(totalPnL), ...}, {label:'交易笔数', value: rts.length}, {label:'盈利笔数', value: rts.filter(r=>Number(r.net_pnl)>0).length}]
   - `profile` 保留 mock 静态信息（name/strategy 等平台信息，非交易数据）
3. `useEffect`：`fetchRoundTrips().then(rts => setStats(rts.length ? deriveStats(rts) : mockDashboardStats)).catch(() => setStats(mockDashboardStats))`

**验证方法**：tsc 无类型错误；dev server 看板显示真实派生统计（无数据回退 mock）。
```

---

## 10. [ ] 测试（§6）

**上下文**：registry 渲染快照、模板编辑器必填校验、快照防漂移展示。

测试文件置于 `src/apps/crypto/web/src/pages/summary/test/`（模块级测试，符合 AGENTS.md）。

### 10.1 `fieldTypeRegistry.test.tsx`
```tsx
import { describe, it, expect, render } from 'vitest'  // 实际用 @testing-library/react
import { getFieldEditor, getFieldViewer, FIELD_TYPES } from '../fieldTypeRegistry'
import type { SummaryFieldDef } from '../summary-api'

const f: SummaryFieldDef = { id: 'f1', type: 'score', label: '纪律分' }
describe('fieldTypeRegistry', () => {
  it('FIELD_TYPES 含 7 种', () => { expect(FIELD_TYPES).toHaveLength(7) })
  it('score 编辑组件渲染滑块', () => {
    const Editor = getFieldEditor('score')
    const { container } = render(<Editor field={f} value={80} onChange={() => {}} />)
    expect(container.querySelector('input[type=range]')).toBeTruthy()
  })
  it('tags 展示组件渲染标签', () => {
    const Viewer = getFieldViewer('tags')
    const { getByText } = render(<Viewer field={{...f, type:'tags'}} value={['a','b']} />)
    expect(getByText('a')).toBeTruthy()
  })
})
```

### 10.2 `SummaryTemplateEditorPage.test.tsx`（必填校验）
```tsx
// 渲染编辑器，name 空 + 字段 label 空 → 保存按钮 disabled
// 填 name + 字段 label → 保存按钮 enabled
// 用 @testing-library/react + userEvent
```

### 10.3 `SummaryDetailPage.test.tsx`（快照防漂移）
```tsx
// mock fetchSummary 返回 template_snapshot=[{id:'f1',type:'text',label:'旧名'}]
// mock fetchTemplate 返回 [{id:'f1',type:'text',label:'新名'}]
// 渲染详情 → 显示"旧名"而非"新名"，证明用快照
```

**验证方法**：
```bash
pnpm --filter @hon/edgeloop/crypto-ui test 2>&1 | tail -30
```
全部测试通过（registry + 编辑器校验 + 详情防漂移）。
```

---

## 11. [ ] 端到端联调（dev server 手动验证 Phase B 完成判据）

**上下文**：验证"交易员能在 UI 上建模板、选 RoundTrip、写总结、查看历史"。需 `services/trading` 运行 + settler 已结算 round-trips（或手动 INSERT 测试数据）。

**验证步骤**：
1. `pnpm --filter @hon/edgeloop/crypto-ui dev` + `services/trading` 启动（Phase A 已归档）。
2. 访问 `/summary/templates/create` → 加 text/score/select 字段 → 保存 → 列表可见。
3. 访问 `/summary/write` → 选 RoundTrip + 选模板 → 作答 → 保存 → 跳 `/summary` 列表可见。
4. 访问 `/summary/:id` → 改模板定义 → 重新进详情 → 仍显示快照旧字段名（防漂移）。
5. 访问 `/trading-journal/ledger` → 显示真实 round-trips（无数据空态）。

**验证方法**：5 步均符合预期即 Phase B 完成。
```

---

## 自检清单

- [ ] spec coverage：模板 CRUD+实时预览（task 3/4）、写总结+真实 RT（task 5）、历史+防漂移（task 6）、fieldTypeRegistry（task 2）、ledger 替换（task 8）、journal 派生（task 9）— 均有对应 task/test
- [ ] placeholder scan：无 `// TODO` 留空，所有页面为完整实现
- [ ] type consistency：复用 `summary-api.ts` 类型，不引入额外类型体操
- [ ] 依赖边界：`pages/summary/*` 仅依赖 `components/ui/*`（shadcn）+ `react-router-dom`，不反向 import 后端
- [ ] DESIGN.md 合规：所有 UI 用 `var(--brand)`/`var(--surface)` 等 tokens，语义色用 oklch（code-reviewer 维度 8 检查）
- [ ] 前端范式：仿 `pretrade-check`，不引入新 UI 库
- [ ] 数据源替换：ledger 真替换、history 已真实（不回退）、journal 派生 + mock fallback
