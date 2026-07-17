import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  fetchTemplate,
  createTemplate,
  updateTemplate,
  type SummaryFieldDef,
  type FieldType,
} from './summary-api'
import { FIELD_TYPES, getFieldEditor } from './fieldTypeRegistry'

/**
 * 字段默认值（用于实时预览渲染）。
 *
 * @param type - 字段类型
 * @returns 该类型的空值
 */
const defaultValueFor = (type: FieldType): unknown =>
  type === 'tags' || type === 'multi-select' ? [] : type === 'number' || type === 'score' ? 0 : ''

/**
 * 总结模板编辑器。
 *
 * 维护 fields 状态，支持动态增删字段，右侧实时预览编辑组件。
 * 必填校验：模板名与每个字段 label 均为必填，缺失则禁用提交。
 */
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
      fetchTemplate(id)
        .then((t) => {
          setName(t.name)
          setDescription(t.description ?? '')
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
      const payload = { name: name.trim(), description: description.trim() || null, fields }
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
                <button onClick={() => removeField(f.id)} className="px-2 py-1.5 rounded text-xs text-[oklch(0.55_0.23_25)] border border-[oklch(0.55_0.23_25/0.3)] hover:bg-[oklch(0.55_0.23_25/0.1)] cursor-pointer">
                  删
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
          <button onClick={addField} className="w-full px-3 py-2 rounded border border-dashed border-[var(--border)] text-sm text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer">
            + 添加字段
          </button>
        </div>
        {/* 右：实时预览 */}
        <div className="space-y-3">
          <div className="text-xs text-[var(--muted)] uppercase tracking-[0.05em] font-semibold">实时预览</div>
          {fields.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">添加字段后在此预览</p>
          ) : (
            fields.map((f) => {
              const Editor = getFieldEditor(f.type)
              return (
                <div key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                  <div className="text-sm font-medium mb-2">
                    {f.label || '（未命名字段）'}
                    {f.required && <span className="text-[oklch(0.55_0.23_25)] ml-1">*</span>}
                  </div>
                  <Editor field={f} value={defaultValueFor(f.type)} onChange={() => {}} />
                </div>
              )
            })
          )}
        </div>
      </main>
      <footer className="app-footer">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>}
        <div className="flex gap-3">
          <button onClick={handleSave} disabled={submitting || invalid}
            className="px-5 py-2 rounded bg-[var(--brand)] text-white text-sm font-medium disabled:opacity-50 hover:opacity-90 cursor-pointer">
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
