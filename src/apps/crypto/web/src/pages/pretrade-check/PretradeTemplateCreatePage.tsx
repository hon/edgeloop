import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { createTemplate, updateTemplate, fetchTemplate, fetchStrategies, type CheckItem, type SuggestionItem, type StrategyOption } from './pretrade-api'
import { Plus, Trash2, GripVertical } from 'lucide-react'

let itemIdCounter = 100
let suggestionIdCounter = 200

const emptyItem = (type: 'check' | 'score' = 'check'): CheckItem => ({
  id: `new-${++itemIdCounter}`,
  type,
  label: '',
  description: '',
  category: '',
  required: false,
  options: type === 'score' ? [{ label: '', value: 50 }, { label: '', value: 100 }] : undefined,
})

const emptySuggestion = (): SuggestionItem => ({
  label: '',
  score: 50,
  description: '',
})

const CATEGORIES = ['标的条件', '身心条件', '外部条件', '']

const PretradeTemplateCreatePage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = !!id

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [strategyId, setStrategyId] = useState('')
  const [strategies, setStrategies] = useState<StrategyOption[]>([])
  const [items, setItems] = useState<CheckItem[]>([emptyItem()])
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([emptySuggestion()])
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetchStrategies().then(setStrategies).catch(() => {})
    if (!id) return
    fetchTemplate(id)
      .then(t => {
        setName(t.name)
        setDescription(t.description)
        setStrategyId(t.strategy_id || '')
        setItems(t.items.length > 0 ? t.items : [emptyItem()])
        setSuggestions(t.suggestions?.length > 0 ? t.suggestions : [emptySuggestion()])
      })
      .catch(() => setError('加载失败'))
  }, [id])

  const updateItem = <K extends keyof CheckItem>(idx: number, key: K, value: CheckItem[K]) => {
    setItems(prev => prev.map((item, i) => i === idx ? { ...item, [key]: value } : item))
  }

  const removeItem = (idx: number) => {
    if (items.length <= 1) return
    setItems(prev => prev.filter((_, i) => i !== idx))
  }

  const addItem = (type: 'check' | 'score') => {
    setItems(prev => [...prev, emptyItem(type)])
  }

  // ── options（评分项子选项）管理 ──
  const addOption = (itemIdx: number) => {
    setItems(prev => prev.map((item, i) => i === itemIdx ? { ...item, options: [...(item.options || []), { label: '', value: 50 }] } : item))
  }

  const updateOption = (itemIdx: number, optIdx: number, key: 'label' | 'value', value: string | number) => {
    setItems(prev => prev.map((item, i) => i === itemIdx ? {
      ...item, options: item.options?.map((opt, j) => j === optIdx ? { ...opt, [key]: value } : opt)
    } : item))
  }

  const removeOption = (itemIdx: number, optIdx: number) => {
    setItems(prev => prev.map((item, i) => i === itemIdx ? { ...item, options: item.options?.filter((_, j) => j !== optIdx) } : item))
  }

  // ── suggestions 管理 ──
  const updateSuggestion = (idx: number, key: keyof SuggestionItem, value: string | number) => {
    setSuggestions(prev => prev.map((s, i) => i === idx ? { ...s, [key]: value } : s))
  }
  const addSuggestion = () => setSuggestions(prev => [...prev, emptySuggestion()])
  const removeSuggestion = (idx: number) => {
    if (suggestions.length <= 1) return
    setSuggestions(prev => prev.filter((_, i) => i !== idx))
  }

  const cleanSuggestions = (ss: SuggestionItem[]) =>
    ss.filter(s => s.label.trim()).map(s => ({ ...s, label: s.label.trim(), description: s.description.trim() }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) { setError('模版名称不能为空'); return }
    const validItems = items.filter(i => i.label.trim())
    if (validItems.length === 0) { setError('至少需要一个检查项'); return }

    const cleaned: CheckItem[] = validItems.map(i => ({
      ...i,
      description: i.description || '',
      category: i.category || undefined,
      options: i.type === 'score' ? (i.options?.filter(o => o.label.trim()) || []) : undefined,
    }))

    setError(null)
    setSubmitting(true)
    try {
      const payload = { name: name.trim(), description: description.trim(), strategy_id: strategyId || undefined, items: cleaned, suggestions: cleanSuggestions(suggestions) }
      if (isEdit) {
        await updateTemplate(id!, payload)
      } else {
        await createTemplate(payload)
      }
      navigate('/pretrade-check/templates')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>{isEdit ? '编辑模版' : '新建模版'}</h1>
      </header>
      <main className="app-main">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 w-full">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {/* 名称 */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">
                模版名称 <span className="text-[oklch(0.55_0.23_25)]">*</span>
              </label>
              <input
                type="text" value={name} onChange={e => setName(e.target.value)}
                placeholder="输入模版名称"
                className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
              />
            </div>

            {/* 描述 */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">描述</label>
              <input
                type="text" value={description} onChange={e => setDescription(e.target.value)}
                placeholder="模版用途说明"
                className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
              />
            </div>

            {/* 关联策略 */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">策略</label>
              <select value={strategyId} onChange={e => setStrategyId(e.target.value)}
                className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] transition-all">
                <option value="">不关联策略</option>
                {strategies.map(s => (
                  <option key={s.strategy_id} value={s.strategy_id}>{s.name}</option>
                ))}
              </select>
            </div>

            {/* 检查项列表 */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--foreground)]">检查项</span>
                <button type="button" onClick={() => addItem('check')} className="px-3 py-1.5 rounded border border-[var(--border)] text-xs bg-transparent hover:bg-[var(--bg)] transition-colors cursor-pointer">
                  <Plus className="inline-block w-3.5 h-3.5 mr-1 align-middle" />添加检查项
                </button>
              </div>

              <div className="flex flex-col gap-2">
                {items.map((item, idx) => (
                  <div key={idx} className="flex flex-col gap-2 p-3 rounded border border-[var(--border)] bg-[var(--bg)]">
                    {/* 第 1 行：类型标签 + 名称 + 类型 + 删除 */}
                    <div className="flex items-start gap-2">
                      <span className={`mt-1 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded shrink-0 ${item.type === 'check' ? 'text-[oklch(0.50_0.20_200)] bg-[oklch(0.50_0.20_200/0.1)]' : 'text-[oklch(0.50_0.20_40)] bg-[oklch(0.50_0.20_40/0.1)]'}`}>
                        {item.type === 'check' ? '勾选' : '打分'}
                      </span>
                      <input type="text" value={item.label} onChange={e => updateItem(idx, 'label', e.target.value)}
                        placeholder="检查项名称"
                        className="flex-1 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] transition-all" />
                      <select value={item.type} onChange={e => updateItem(idx, 'type', e.target.value as 'check' | 'score')}
                        className="px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none">
                        <option value="check">勾选</option>
                        <option value="score">打分</option>
                      </select>
                      <button type="button" onClick={() => removeItem(idx)}
                        className="px-2 py-1.5 text-xs text-[oklch(0.55_0.23_25)] hover:underline bg-transparent border-0 cursor-pointer shrink-0"
                        disabled={items.length <= 1}><Trash2 className="inline-block w-3.5 h-3.5 align-middle" /></button>
                    </div>
                    {/* 第 2 行：说明 + 分类 + 必填 */}
                    <div className="flex gap-2">
                      <input type="text" value={item.description || ''} onChange={e => updateItem(idx, 'description', e.target.value)}
                        placeholder="说明"
                        className="flex-1 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] transition-all" />
                      <select value={item.category || ''} onChange={e => updateItem(idx, 'category', e.target.value || undefined)}
                        className="w-28 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none">
                        {CATEGORIES.map(c => (
                          <option key={c} value={c}>{c || '无分类'}</option>
                        ))}
                      </select>
                      <label className="flex items-center gap-1 text-xs text-[var(--muted)] cursor-pointer whitespace-nowrap">
                        <input type="checkbox" checked={item.required ?? false} onChange={e => updateItem(idx, 'required', e.target.checked)}
                          className="accent-[oklch(0.55_0.25_280)]" />
                        必填
                      </label>
                    </div>
                    {/* 第 3 行：评分选项编辑器（仅 score 类型） */}
                    {item.type === 'score' && (
                      <div className="ml-5 flex flex-col gap-1.5">
                        <span className="text-xs text-[var(--muted)]">评分选项</span>
                        {item.options?.map((opt, oi) => (
                          <div key={oi} className="flex items-center gap-2">
                            <input type="text" value={opt.label} onChange={e => updateOption(idx, oi, 'label', e.target.value)}
                              placeholder="选项名称"
                              className="flex-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--surface)] text-xs outline-none focus:border-[oklch(0.55_0.25_280)] transition-all" />
                            <input type="number" value={opt.value} onChange={e => updateOption(idx, oi, 'value', Number(e.target.value))}
                              className="w-16 px-2 py-1 rounded border border-[var(--border)] bg-[var(--surface)] text-xs outline-none" min={0} max={100} />
                            <button type="button" onClick={() => removeOption(idx, oi)}
                              className="text-[oklch(0.55_0.23_25)] bg-transparent border-0 cursor-pointer p-0.5"
                              disabled={(item.options?.length ?? 0) <= 1}><Trash2 className="w-3 h-3" /></button>
                          </div>
                        ))}
                        <button type="button" onClick={() => addOption(idx)}
                          className="self-start px-2 py-1 text-xs text-[oklch(0.55_0.25_280)] bg-transparent border-0 cursor-pointer hover:underline">
                          + 添加打分项
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 评分建议描述 */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--foreground)]">评分建议文案</span>
                <button type="button" onClick={addSuggestion}
                  className="px-3 py-1.5 rounded border border-[var(--border)] text-xs bg-transparent hover:bg-[var(--bg)] transition-colors cursor-pointer">
                  <Plus className="inline-block w-3.5 h-3.5 mr-1 align-middle" />添加建议
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {suggestions.map((s, idx) => (
                  <div key={idx} className="flex items-start gap-2 p-3 rounded border border-[var(--border)] bg-[var(--bg)]">
                    <input type="text" value={s.label} onChange={e => updateSuggestion(idx, 'label', e.target.value)}
                      placeholder="建议标题（如：强烈建议开仓）"
                      className="flex-1 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] transition-all" />
                    <div className="flex items-center gap-1 text-xs text-[var(--muted)] shrink-0">
                      <span>≥</span>
                      <input type="number" value={s.score} onChange={e => updateSuggestion(idx, 'score', Number(e.target.value))}
                        className="w-14 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none" min={0} max={100} />
                    </div>
                    <input type="text" value={s.description} onChange={e => updateSuggestion(idx, 'description', e.target.value)}
                      placeholder="描述"
                      className="w-48 px-2 py-1.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] transition-all" />
                    <button type="button" onClick={() => removeSuggestion(idx)}
                      className="text-[oklch(0.55_0.23_25)] bg-transparent border-0 cursor-pointer p-1 shrink-0"
                      disabled={suggestions.length <= 1}><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>

            {error && <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>}

            <div className="flex items-center gap-3 pt-2">
              <button type="submit" disabled={submitting}
                className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm disabled:opacity-50 hover:bg-[oklch(0.40_0.20_280)] transition-colors cursor-pointer">
                {submitting ? '保存中...' : isEdit ? '保存修改' : '创建模版'}
              </button>
              <Link to="/pretrade-check/templates" className="px-4 py-2 rounded border border-[var(--border)] text-sm no-underline text-[var(--foreground)] hover:bg-[var(--bg)] transition-colors">取消</Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}

export default PretradeTemplateCreatePage
