import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  fetchTemplate,
  createTemplate,
  updateTemplate,
  type SummaryFieldDef,
  type FieldType,
} from './summary-api'
import { fetchStrategies, type StrategyOption } from '../../api/strategies'
import { FIELD_TYPES } from './fieldTypeRegistry'

/**
 * 总结模板编辑器。
 *
 * 维护 fields 状态，支持动态增删字段。
 * 必填校验：模板名与每个字段 label 均为必填，缺失则禁用提交。
 */
const SummaryTemplateEditorPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = !!id

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [strategyId, setStrategyId] = useState('')
  const [strategies, setStrategies] = useState<StrategyOption[]>([])
  const [fields, setFields] = useState<SummaryFieldDef[]>([])
  const [loading, setLoading] = useState(isEdit)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchStrategies().then(setStrategies).catch(() => {})
    if (isEdit && id) {
      fetchTemplate(id)
        .then((t) => {
          setName(t.name)
          setDescription(t.description ?? '')
          setStrategyId(t.strategy_id || '')
          setFields(t.fields)
        })
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false))
    }
  }, [id, isEdit])

  const addField = useCallback(() => {
    setFields((prev) => [...prev, { id: crypto.randomUUID(), type: 'text', label: '', required: false }])
  }, [])
  const updateField = useCallback((fid: string, patch: Partial<SummaryFieldDef>) => {
    setFields((prev) => prev.map((f) => (f.id === fid ? { ...f, ...patch } : f)))
  }, [])
  const removeField = useCallback((fid: string) => {
    setFields((prev) => prev.filter((f) => f.id !== fid))
  }, [])

  const invalid = !name.trim() || fields.some((f) => !f.label.trim())
  const handleSave = async () => {
    if (invalid) {
      setError('模板名与每个字段 label 均为必填')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const payload = { name: name.trim(), description: description.trim() || null, strategy_id: strategyId || undefined, fields }
      if (isEdit && id) await updateTemplate(id, payload)
      else await createTemplate(payload)
      navigate('/summary/templates')
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="app">
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header"><h1>{isEdit ? '编辑模板' : '新建模板'}</h1></header>
      <main className="app-main grid grid-cols-1 gap-4">
        {/* 左：编辑区 */}
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[var(--foreground)]">
              模板名称 <span className="text-[oklch(0.55_0.23_25)]">*</span>
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="输入模板名称"
              className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[var(--foreground)]">描述</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="描述（可选）"
              className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="strategy-select" className="text-sm font-medium text-[var(--foreground)]">策略</label>
            <select id="strategy-select" aria-label="策略" value={strategyId} onChange={(e) => setStrategyId(e.target.value)}
              className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all">
              <option value="">不关联策略</option>
              {strategies.map((s) => (
                <option key={s.strategy_id} value={s.strategy_id}>{s.name}</option>
              ))}
            </select>
          </div>
          {fields.map((f) => (
            <div key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2">
              <div className="flex gap-2">
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="text-sm font-medium text-[var(--foreground)]">
                    {f.required ? '字段名 *' : '字段名'}
                  </label>
                  <input value={f.label} onChange={(e) => updateField(f.id, { label: e.target.value })} placeholder="字段名称"
                    className="w-full px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
                </div>
                <select value={f.type} onChange={(e) => updateField(f.id, { type: e.target.value as FieldType })}
                  className="px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm self-end">
                  {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <button onClick={() => removeField(f.id)} className="px-2 py-1.5 rounded text-[oklch(0.55_0.23_25)] border border-[oklch(0.55_0.23_25/0.3)] hover:bg-[oklch(0.55_0.23_25/0.1)] cursor-pointer self-end" aria-label="删除字段">
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-trash-2 w-3.5 h-3.5" aria-hidden="true">
                    <path d="M10 11v6"></path>
                    <path d="M14 11v6"></path>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path>
                    <path d="M3 6h18"></path>
                    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  </svg>
                </button>
              </div>
              {(f.type === 'select' || f.type === 'multi-select') && (
                <input value={(f.options ?? []).map((o) => `${o.label}:${o.value}`).join(', ')} placeholder="选项 label:value 逗号分隔"
                  onChange={(e) => updateField(f.id, {
                    options: e.target.value.split(',').map((s) => {
                      const [l, v] = s.split(':')
                      return { label: l.trim(), value: v?.trim() ?? l.trim() }
                    }),
                  })}
                  className="w-full px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm" />
              )}
              <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <input type="checkbox" checked={!!f.required} onChange={(e) => updateField(f.id, { required: e.target.checked })} />
                必填
              </label>
            </div>
          ))}
          <button onClick={addField} className="w-full px-3 py-2 rounded border border-dashed border-[var(--border)] text-sm text-[var(--muted)] hover:border-[oklch(0.55_0.25_280)] hover:text-[oklch(0.55_0.25_280)] cursor-pointer">
            + 添加字段
          </button>
        </div>
      </main>
      <footer className="app-footer">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>}
        {!error && invalid && (
          <p className="text-sm text-[oklch(0.55_0.23_25)]">模板名与每个字段名均为必填</p>
        )}
        <div className="flex gap-3">
          <button onClick={handleSave} disabled={submitting || invalid}
            className="px-5 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm font-medium disabled:opacity-50 hover:bg-[oklch(0.40_0.20_280)] transition-colors cursor-pointer">
            {submitting ? '保存中...' : '保存模板'}
          </button>
          <Link to="/summary/templates" className="px-5 py-2 rounded text-sm text-[var(--muted)] hover:text-[var(--foreground)] no-underline">
            取消
          </Link>
        </div>
      </footer>
    </div>
  )
}

export default SummaryTemplateEditorPage
