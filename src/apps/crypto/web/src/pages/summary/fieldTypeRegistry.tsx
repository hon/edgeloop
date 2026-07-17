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
  <span className="text-sm font-mono tabular-nums">{String(value ?? '—')}</span>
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
  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono bg-[var(--surface-alt)] text-[var(--muted)] border border-[var(--border)]">{String(Number(value) || 0)}/100</span>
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

/**
 * 取编辑组件。
 *
 * @param type - 字段类型
 * @returns 对应的编辑组件
 */
export function getFieldEditor(type: FieldType): ComponentType<FieldEditorProps> {
  return registry.get(type)?.Editor ?? TextEditor
}

/**
 * 取展示组件。
 *
 * @param type - 字段类型
 * @returns 对应的展示组件
 */
export function getFieldViewer(type: FieldType): ComponentType<FieldViewerProps> {
  return registry.get(type)?.Viewer ?? TextViewer
}

/**
 * 扩展第 8 种类型（开闭原则）。
 *
 * @param type - 新类型
 * @param reg - 注册项（编辑+展示组件）
 */
export function registerFieldType(type: FieldType, reg: FieldTypeRegistration): void {
  registry.set(type, reg)
}
