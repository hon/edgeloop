import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { createTemplate, updateTemplate, fetchTemplate, fetchStrategies, type CheckItem, type CategoryDef, type StatusItem, type StrategyOption } from './pretrade-api'
import { Plus, Trash2, X, ChevronRight } from 'lucide-react'

let itemIdCounter = 100
let catIdCounter = 300

const emptyItem = (): CheckItem => ({
  id: `new-${++itemIdCounter}`,
  type: 'score',
  label: '',
  description: '',
  categoryId: undefined,
  required: false,
  options: [
    { label: '不合格', value: 0 },
    { label: '合格', value: 5, default: true },
  ],
})

const emptyStatusItem = (rank = 'C'): StatusItem => ({
  type: 'info',
  threshold: 50,
  text: '',
  rank,
})

const emptyCategory = (): CategoryDef => ({
  id: `cat-${++catIdCounter}`,
  label: '',
  weight: Math.round(100 / 3),
})

const DEFAULT_CATEGORIES: CategoryDef[] = [
  { id: 'cat-condition', label: '标的条件', weight: 34 },
  { id: 'cat-mind', label: '身心条件', weight: 33 },
  { id: 'cat-external', label: '外部条件', weight: 33 },
]

const STATUS_TYPE_OPTIONS = [
  { value: 'success', label: 'success', color: 'text-green-600 bg-green-100' },
  { value: 'info', label: 'info', color: 'text-blue-600 bg-blue-100' },
  { value: 'warning', label: 'warning', color: 'text-yellow-600 bg-yellow-100' },
  { value: 'error', label: 'error', color: 'text-red-600 bg-red-100' },
]

const STATUS_TYPE_MAP: Record<string, string> = {
  success: 'bg-[oklch(0.50_0.20_150)/0.15] text-[oklch(0.40_0.18_150)]',
  info: 'bg-[oklch(0.50_0.20_250)/0.15] text-[oklch(0.40_0.18_250)]',
  warning: 'bg-[oklch(0.60_0.20_80)/0.15] text-[oklch(0.45_0.18_80)]',
  error: 'bg-[oklch(0.55_0.23_25)/0.15] text-[oklch(0.45_0.20_25)]',
}

const PretradeTemplateCreatePage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = !!id

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [strategyId, setStrategyId] = useState('')
  const [strategies, setStrategies] = useState<StrategyOption[]>([])
  const [categories, setCategories] = useState<CategoryDef[]>(DEFAULT_CATEGORIES)
  const [items, setItems] = useState<CheckItem[]>([])
  const [status, setStatus] = useState<StatusItem[]>([
    { type: 'error', threshold: 0, text: '综合条件不足，坚决不做任何交易决策。', rank: 'C' },
    { type: 'warning', threshold: 60, text: '条件较弱，建议等待更有利的时机。', rank: 'B' },
    { type: 'info', threshold: 70, text: '存在短板，建议注意控制风险。', rank: 'A' },
    { type: 'success', threshold: 80, text: '标的清晰，状态良好，把握机会！', rank: 'A+' },
  ])
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set(DEFAULT_CATEGORIES.map(c => c.id)))

  useEffect(() => {
    fetchStrategies().then(setStrategies).catch(() => {})
    if (!id) return
    fetchTemplate(id)
      .then(t => {
        setName(t.name)
        setDescription(t.description)
        setStrategyId(t.strategy_id || '')
        setCategories(t.categories?.length > 0 ? t.categories : DEFAULT_CATEGORIES)
        const loadedCats = t.categories?.length > 0 ? t.categories : DEFAULT_CATEGORIES
        setCategories(loadedCats)
        setExpandedCats(new Set(loadedCats.map(c => c.id)))
        setItems(t.items?.length > 0 ? t.items : [])
        setStatus(t.status?.length > 0 ? t.status : [
          { type: 'error', threshold: 0, text: '综合条件不足，坚决不做任何交易决策。', rank: 'C' },
          { type: 'warning', threshold: 60, text: '条件较弱，建议等待更有利的时机。', rank: 'B' },
          { type: 'info', threshold: 70, text: '存在短板，建议注意控制风险。', rank: 'A' },
          { type: 'success', threshold: 80, text: '标的清晰，状态良好，把握机会！', rank: 'A+' },
        ])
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

  // ── 分类管理 ──
  const toggleCategory = (id: string) => {
    setExpandedCats(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }
  const updateCategory = (idx: number, key: keyof CategoryDef, value: string | number) => {
    setCategories(prev => prev.map((c, i) => i === idx ? { ...c, [key]: value } : c))
  }
  const addCategory = () => {
    const newCat = emptyCategory()
    setCategories(prev => [...prev, newCat])
    setExpandedCats(prev => new Set(prev).add(newCat.id))
  }
  const removeCategory = (idx: number) => {
    if (categories.length <= 1) return
    const cat = categories[idx]
    setCategories(prev => prev.filter((_, i) => i !== idx))
    // 同时删除该分类下的所有检查项
    setItems(prev => prev.filter(item => item.categoryId !== cat.id))
  }

  // ── status 管理 ──
  const updateStatusItem = (idx: number, key: keyof StatusItem, value: string | number) => {
    setStatus(prev => prev.map((s, i) => i === idx ? { ...s, [key]: value } : s))
  }
  const addStatusItem = () => setStatus(prev => [...prev, emptyStatusItem('A')])
  const removeStatusItem = (idx: number) => {
    if (status.length <= 1) return
    setStatus(prev => prev.filter((_, i) => i !== idx))
  }

  // ── 分类下的检查项管理 ──
  const addItemToCategory = (catId: string) => {
    const item = emptyItem('score')
    setItems(prev => [...prev, { ...item, categoryId: catId }])
  }

  const getItemsByCategory = (catId: string) => items.filter(i => i.categoryId === catId)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) { setError('模版名称不能为空'); return }
    const validCategories = categories.filter(c => c.label.trim())
    if (validCategories.length === 0) { setError('至少需要一个分类'); return }
    const validItems = items.filter(i => i.label.trim())
    if (validItems.length === 0) { setError('至少需要一个检查项'); return }

    const cleaned: CheckItem[] = validItems.map(i => ({
      ...i,
      description: i.description || '',
      categoryId: i.categoryId || undefined,
      options: i.options?.filter(o => o.label.trim()) || [],
    }))

    // 确保分类权重为整数
    const cleanedCategories = validCategories.map(c => ({ ...c, weight: Math.round(c.weight) }))

    setError(null)
    setSubmitting(true)
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        strategy_id: strategyId || undefined,
        items: cleaned,
        status: status.filter(s => s.text.trim()),
        categories: cleanedCategories,
      }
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
        <div className="rounded-lg bg-[var(--surface)] p-6 w-full">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {/* 名称 */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">
                模版名称 <span className="text-[oklch(0.55_0.23_25)]">*</span>
              </label>
              <input
                type="text" value={name} onChange={e => setName(e.target.value)}
                placeholder="输入模版名称"
                className="px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
              />
            </div>

            {/* 描述 */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">描述</label>
              <input
                type="text" value={description} onChange={e => setDescription(e.target.value)}
                placeholder="模版用途说明"
                className="px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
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

            {/* 检查分类 */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--foreground)]">检查分类</span>
                <button type="button" onClick={addCategory}
                  className="px-3 py-1.5 rounded border border-[var(--border)] text-xs bg-transparent hover:bg-[var(--bg)] transition-colors cursor-pointer">
                  <Plus className="inline-block w-3.5 h-3.5 mr-1 align-middle" />添加分类
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {categories.map((cat, ci) => {
                  const catItems = getItemsByCategory(cat.id)
                  return (
                    <div key={cat.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                      {/* 分类头：展开/收起 + 名称 + 权重 + 删除 */}
                      <div className="flex items-center gap-3 p-3 border-b border-[var(--border)] cursor-pointer select-none" onClick={() => toggleCategory(cat.id)}>
                        <ChevronRight className={`w-3.5 h-3.5 text-[var(--muted)] ${expandedCats.has(cat.id) ? 'rotate-90' : ''}`} />
                        <input type="text" value={cat.label} onChange={e => { e.stopPropagation(); updateCategory(ci, 'label', e.target.value) }}
                          placeholder="分类名称"
                          className="flex-1 px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-[var(--muted)]">权重</span>
                          <input type="number" min={0} max={100} value={cat.weight}
                            onChange={e => { e.stopPropagation(); updateCategory(ci, 'weight', Number(e.target.value)) }}
                            className="w-16 px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
                          <span className="text-xs text-[var(--muted)]">%</span>
                        </div>
                        <button type="button" onClick={e => { e.stopPropagation(); removeCategory(ci) }}
                          className="text-[oklch(0.55_0.23_25)] bg-transparent border-0 cursor-pointer p-1 shrink-0"
                          disabled={categories.length <= 1}><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>

                      {/* 分类下的检查项 */}
                      {expandedCats.has(cat.id) && (
                      <div className="flex flex-col">
                        {catItems.map((item, itemIdx) => {
                          const globalIdx = items.findIndex(i => i.id === item.id)
                          return (
                            <div key={item.id} className="flex flex-col gap-1.5 p-3 border-b border-dashed border-[var(--border)]">
                              {/* 第 1 行：名称 + 必填 + 删除 */}
                              <div className="flex items-center gap-2">
                                <input type="text" value={item.label} onChange={e => updateItem(globalIdx, 'label', e.target.value)}
                                  placeholder="检查项名称"
                                  className="flex-1 px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
                                <label className="flex items-center gap-1 text-xs text-[var(--muted)] cursor-pointer whitespace-nowrap shrink-0">
                                  <input type="checkbox" checked={item.required ?? false} onChange={e => updateItem(globalIdx, 'required', e.target.checked)}
                                    className="accent-[oklch(0.55_0.25_280)]" />
                                  必填
                                </label>
                                <button type="button" onClick={() => removeItem(globalIdx)}
                                  className="px-2 py-1.5 text-xs text-[oklch(0.55_0.23_25)] hover:underline bg-transparent border-0 cursor-pointer shrink-0"><Trash2 className="inline-block w-3.5 h-3.5 align-middle" /></button>
                              </div>
                              {/* 第 2 行：说明 */}
                              <input type="text" value={item.description || ''} onChange={e => updateItem(globalIdx, 'description', e.target.value)}
                                placeholder="描述说明"
                                 className="px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
                              <div className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-[var(--muted)]">评分选项</span>
                                  <button type="button" onClick={() => addOption(globalIdx)}
                                    className="text-xs text-[oklch(0.55_0.25_280)] bg-transparent border-0 cursor-pointer hover:underline">
                                    <Plus className="inline-block w-3 h-3 align-middle" />
                                  </button>
                                </div>
                                {item.options?.map((opt, oi) => (
                                  <div key={oi} className="flex items-center gap-2">
                                    <button type="button" onClick={() => {
                                      const updated = item.options?.map((o, idx) => ({ ...o, default: idx === oi }))
                                      setItems(prev => prev.map((itm, i) => i === globalIdx ? { ...itm, options: updated } : itm))
                                    }}
                                      className={`text-[10px] px-1.5 py-0.5 rounded border cursor-pointer ${opt.default ? 'bg-[oklch(0.55_0.25_280)] text-white border-[oklch(0.55_0.25_280)]' : 'bg-transparent text-[var(--muted)] border-[var(--border)]'}`}>
                                      默认
                                    </button>
                                    <input type="text" value={opt.label} onChange={e => updateOption(globalIdx, oi, 'label', e.target.value)}
                                      placeholder="选项名称"
                                      className="flex-1 px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
                                    <input type="number" value={opt.value} onChange={e => updateOption(globalIdx, oi, 'value', Number(e.target.value))}
                                      className="w-16 px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-xs outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" min={0} max={100} />
                                    <button type="button" onClick={() => removeOption(globalIdx, oi)}
                                      className="text-xs text-[oklch(0.55_0.23_25)] bg-transparent border-0 cursor-pointer hover:underline"
                                      disabled={(item.options?.length ?? 0) <= 1}><X className="inline-block w-3 h-3 align-middle" /></button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )
                        })}
                        <button type="button" onClick={() => addItemToCategory(cat.id)}
                          className="self-center px-5 py-2.5 mt-3 mb-0 rounded border border-dashed border-[var(--border)] text-xs text-[var(--muted)] bg-transparent hover:bg-[var(--bg)] hover:text-[var(--foreground)] transition-all cursor-pointer">
                          <Plus className="inline-block w-3 h-3 mr-1 align-middle" />添加检查项
                        </button>
                      </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* 建议等级 */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--foreground)]">建议等级</span>
                <button type="button" onClick={addStatusItem}
                  className="px-3 py-1.5 rounded border border-[var(--border)] text-xs bg-transparent hover:bg-[var(--bg)] transition-colors cursor-pointer">
                  <Plus className="inline-block w-3.5 h-3.5 mr-1 align-middle" />添加等级
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {status.map((s, idx) => (
                  <div key={idx} className="flex items-start gap-2 rounded bg-[var(--bg)]">
                    {/* 等级标识 */}
                    <input type="text" value={s.rank} onChange={e => updateStatusItem(idx, 'rank', e.target.value)}
                      placeholder="A+"
                      className="w-10 px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm font-bold text-center outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
                    {/* 阈值 */}
                    <div className="flex items-center gap-1 text-xs text-[var(--muted)] shrink-0">
                      <span>≥</span>
                      <input type="number" value={s.threshold} onChange={e => updateStatusItem(idx, 'threshold', Number(e.target.value))}
                        className="w-14 px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" min={0} max={100} />
                    </div>
                    {/* 类型色标 */}
                    <select value={s.type} onChange={e => updateStatusItem(idx, 'type', e.target.value)}
                      className={`px-2 py-1.5 rounded border border-[var(--border)] text-xs font-medium outline-none ${STATUS_TYPE_MAP[s.type] || ''}`}>
                      {STATUS_TYPE_OPTIONS.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                    {/* 建议文案 */}
                    <input type="text" value={s.text} onChange={e => updateStatusItem(idx, 'text', e.target.value)}
                      placeholder="建议文案"
                      className="flex-1 px-2.5 py-2.5 rounded border border-[var(--border)] bg-[var(--surface)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all" />
                    <button type="button" onClick={() => removeStatusItem(idx)}
                      className="text-[oklch(0.55_0.23_25)] bg-transparent border-0 cursor-pointer p-1 shrink-0"
                      disabled={status.length <= 1}><Trash2 className="w-3.5 h-3.5" /></button>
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
