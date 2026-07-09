import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { Command, CommandInput, CommandList, CommandItem } from '../../components/ui/command'
import {
  fetchTemplates,
  fetchTemplate,
  fetchCheck,
  createCheck,
  updateCheck,
  fetchInstruments,
  type PretradeTemplate,
  type CheckItem,
  type CheckResultItem,
  type CategoryDef,
  type InstrumentItem,
  type SuggestionItem,
  type StatusMeta,
} from './pretrade-api'

const RECENT_SYMBOLS_KEY = 'pretrade-recent-symbols'
const MAX_RECENT = 8

interface RecentItem { symbol: string; name: string }

function getRecentSymbols(): RecentItem[] {
  try {
    const raw = localStorage.getItem(RECENT_SYMBOLS_KEY)
    if (!raw) return []
    const data = JSON.parse(raw)
    // 兼容老格式：纯 symbol 字符串数组 → 迁移为 {symbol, name}
    if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'string') return data.map(s => ({ symbol: s, name: s }))
    return data as RecentItem[]
  } catch {
    return []
  }
}

function saveRecentSymbol(item: { symbol: string; name: string }) {
  const existing = getRecentSymbols().filter(s => s.symbol !== item.symbol)
  const updated = [item, ...existing].slice(0, MAX_RECENT)
  localStorage.setItem(RECENT_SYMBOLS_KEY, JSON.stringify(updated))
}

interface CategoryGroup {
  id: string
  label: string
  items: CheckItem[]
}

function groupByCategory(items: CheckItem[], categories: CategoryDef[]): CategoryGroup[] {
  // 从 CategoryDef 构建 id→label 查找表
  const catMap = new Map(categories.map(c => [c.id, c]))
  // 按 categoryId 分组
  const map = new Map<string, CheckItem[]>()
  for (const item of items) {
    const catId = item.categoryId || ''
    const group = map.get(catId)
    if (group) { group.push(item) } else { map.set(catId, [item]) }
  }
  // 按分类 weight 降序排列，分类内按 weight 降序
  const entries = Array.from(map.entries())
  entries.sort((a, b) => {
    const wA = catMap.get(a[0])?.weight ?? 0
    const wB = catMap.get(b[0])?.weight ?? 0
    return wB - wA
  })
  return entries.map(([catId, items]) => {
    const def = catMap.get(catId)
    return {
      id: catId || '未分类',
      label: def?.label || catId || '未分类',
      items: items.sort((x, y) => (y.weight ?? 0) - (x.weight ?? 0)),
    }
  })
}

function calcScore(
  items: CheckItem[],
  answers: Map<string, CheckResultItem>,
  catDefs: CategoryDef[],
  statusDefs: SuggestionItem[],
): { total: number; statusMeta: StatusMeta; perCategory: Map<string, { earned: number; max: number }> } {
  // 检查否决权（veto）：遍历带 veto 的项，若分值触发则直接返回 error
  for (const item of items) {
    if (!item.veto?.trigger_values?.length) continue
    const a = answers.get(item.id)
    if (a && item.veto.trigger_values.includes(a.score_value ?? 0)) {
      const perCategory = new Map<string, { earned: number; max: number }>()
      return {
        total: 0,
        statusMeta: { type: 'error', rank: 'C', text: `${item.title || item.label}未通过` },
        perCategory,
      }
    }
  }

  // 按 categoryId 分组，计算每类实得分和最大可能分
  const perCategory = new Map<string, { earned: number; max: number }>()
  const catItemMap = new Map<string, CheckItem[]>()
  for (const item of items) {
    const catId = item.categoryId || ''
    const group = catItemMap.get(catId)
    if (group) group.push(item)
    else catItemMap.set(catId, [item])
  }
  for (const [catId, catItems] of catItemMap) {
    let earned = 0
    let maxVal = 0
    for (const item of catItems) {
      const a = answers.get(item.id)
      if (item.type === 'check') {
        maxVal += 1
        earned += a?.checked ? 1 : 0
      } else if (item.options?.length) {
        const itemMax = Math.max(...item.options.map(o => o.value))
        maxVal += itemMax
        earned += a?.score_value ?? 0
      }
    }
    perCategory.set(catId, { earned, max: maxVal })
  }
  // 加权总分 = Σ(earned/max × weight)
  let total = 0
  for (const cat of catDefs) {
    const cs = perCategory.get(cat.id)
    if (cs && cs.max > 0) {
      total += Math.round((cs.earned / cs.max) * cat.weight)
    }
  }
  const clamped = Math.max(0, Math.min(100, total))

  // 阈值匹配：从 statusDefs 中按 threshold 降序匹配
  let statusMeta: StatusMeta = { type: 'failed', rank: 'C', text: '' }
  if (statusDefs.length) {
    const sorted = [...statusDefs].sort((a, b) => b.threshold - a.threshold)
    const matched = sorted.find(s => clamped >= s.threshold) || sorted[sorted.length - 1]
    statusMeta = { type: matched.type, rank: matched.rank, text: matched.text }
  }
  return { total: clamped, statusMeta, perCategory }
}

const PretradeCheckFormPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = !!id

  // 创建模式：模版列表 && 选中模版详情
  const [templates, setTemplates] = useState<PretradeTemplate[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [templateDetail, setTemplateDetail] = useState<PretradeTemplate | null>(null)

  // 标的 && 作答
  const [recentSymbols, setRecentSymbols] = useState<RecentItem[]>([])
  const [answers, setAnswers] = useState<Map<string, CheckResultItem>>(new Map())

  // UI 状态
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  // Combobox 状态
  const [searchResults, setSearchResults] = useState<InstrumentItem[]>([])
  const [selectedInstrument, setSelectedInstrument] = useState<InstrumentItem | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const searchTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    setMounted(true)
    setRecentSymbols(getRecentSymbols())
  }, [])

  // 加载初始数据
  useEffect(() => {
    if (isEdit && id) {
      // 编辑模式：加载检查记录
      Promise.all([
        fetchCheck(id).catch(() => null),
        fetchTemplates().catch(() => []),
      ]).then(([check, tpls]) => {
        if (!check) {
          setError('检查记录不存在')
          setLoading(false)
          return
        }
        setTemplates(tpls)
        // 预填标的（ponytail: instrument_id 可能是 UUID 或 symbol，仅作显示用，后续可通过 fetchInstrumentById 精确填充）
        if (check.instrument_id) {
          setSearchQuery(check.instrument_id)
          setSelectedInstrument({
            id: check.instrument_id,
            exchange: '',
            symbol: check.instrument_id,
            name: check.instrument_id,
            market_type: '',
            instrument_type: '',
          })
        }
        // 将 answers 填入 Map
        const answersArr = Array.isArray(check.answers) ? check.answers as CheckResultItem[] : []
        setAnswers(new Map(answersArr.map(a => [a.item_id, a])))
        // 找到对应模版
        const tpl = tpls.find(t => t.id === check.template_id)
        if (tpl) {
          setSelectedTemplateId(tpl.id)
          setTemplateDetail(tpl)
        } else {
          // 模版可能已删除，用 check 中的 template 快照
          const snapshot = check.template as { items?: CheckItem[]; status?: SuggestionItem[]; name?: string }
          if (snapshot.items) {
            const catDefs = check.template as { categories?: CategoryDef[] }
            setTemplateDetail({
              id: check.template_id,
              name: snapshot.name || '未知模版',
              description: '',
              items: snapshot.items,
              status: snapshot.status || [],
              categories: catDefs.categories || [],
              created_at: check.created_at,
              updated_at: check.checked_at,
            })
          }
        }
        setLoading(false)
      })
    } else {
      // 创建模式：加载模版列表，默认选中第一个
      fetchTemplates()
        .then(tpls => {
          setTemplates(tpls)
          if (tpls.length > 0) setSelectedTemplateId(tpls[0].id)
        })
        .catch(() => setError('加载模版失败'))
        .finally(() => setLoading(false))
    }
  }, [id, isEdit])

  // 选中模版时加载详情
  useEffect(() => {
    if (!isEdit && selectedTemplateId) {
      setTemplateDetail(null)
      setAnswers(new Map())
      fetchTemplate(selectedTemplateId)
        .then(t => {
          setTemplateDetail(t)
          // 初始化 answers Map：勾选题默认未勾选，打分题取默认选项
          const initial = new Map<string, CheckResultItem>()
          for (const item of t.items) {
            if (item.type === 'check') {
              initial.set(item.id, { item_id: item.id, type: 'check', label: item.label, checked: false })
            } else if (item.type === 'score') {
              const defaultOpt = item.options?.find(o => o.default)
              initial.set(item.id, {
                item_id: item.id,
                type: 'score',
                label: item.label,
                checked: true,
                score_value: defaultOpt?.value ?? item.options?.[0]?.value ?? 0,
              })
            }
          }
          setAnswers(initial)
        })
        .catch(() => setError('加载模版详情失败'))
    }
  }, [selectedTemplateId, isEdit])

  // ── 作答操作 ──

  const setChecked = useCallback((itemId: string, checked: boolean) => {
    setAnswers(prev => {
      const next = new Map(prev)
      const existing = next.get(itemId)
      if (existing) next.set(itemId, { ...existing, checked })
      return next
    })
  }, [])

  const setScoreValue = useCallback((itemId: string, value: number) => {
    setAnswers(prev => {
      const next = new Map(prev)
      const existing = next.get(itemId) || { item_id: itemId, type: 'score' as const, label: '', checked: true }
      next.set(itemId, { ...existing, checked: true, score_value: value })
      return next
    })
  }, [])

  // ── 当前模版的 items ──
  const currentItems = useMemo(() => {
    if (templateDetail) return templateDetail.items
    return []
  }, [templateDetail])

  const categories = useMemo(() => groupByCategory(currentItems, templateDetail?.categories || []), [currentItems, templateDetail?.categories])

  // ── 评分计算（含 veto 检查） ──
  const { total: totalScore, statusMeta, perCategory } = useMemo(
    () => calcScore(currentItems, answers, templateDetail?.categories || [], templateDetail?.status || []),
    [currentItems, answers, templateDetail?.categories, templateDetail?.status],
  )

  // ── 必填项检查 ──
  const incompleteRequired = useMemo(() => {
    return currentItems.filter(item => {
      if (!item.required) return false
      const a = answers.get(item.id)
      if (item.type === 'check') return !a?.checked
      return false
    })
  }, [currentItems, answers])

  const handleSymbolSelect = useCallback((item: InstrumentItem) => {
    setSelectedInstrument(item)
    setSearchQuery(item.name)
    setSearchResults([])
    saveRecentSymbol({ symbol: item.symbol, name: item.name })
    setRecentSymbols(getRecentSymbols())
  }, [])

  const handleSearch = useCallback((q: string) => {
    setSearchQuery(q)
    setSelectedInstrument(null)
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    if (!q.trim()) { setSearchResults([]); return }
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetchInstruments(q.trim())
        setSearchResults(res)
      } catch { setSearchResults([]) }
    }, 200)
  }, [])

  const handleSave = async () => {
    if (incompleteRequired.length > 0) {
      setError(`请完成所有必填项（${incompleteRequired.map(i => i.label).join('、')}）`)
      return
    }
    if (!selectedTemplateId) {
      setError('请先选择模版')
      return
    }
    if (!selectedInstrument) {
      setError('请先选择标的名称')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      const payload = {
        answers: Array.from(answers.values()),
        score: totalScore,
        status: statusMeta.type === 'error' ? 'error' : (statusMeta.type === 'success' || statusMeta.type === 'info' ? 'passed' : 'failed'),
        status_meta: statusMeta,
      }

      if (isEdit && id) {
        await updateCheck(id, payload)
      } else {
        await createCheck({
          template_id: selectedTemplateId,
          instrument_id: selectedInstrument?.id || null,
          ...payload,
        })
      }
      navigate('/pretrade-check/checks')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  // ── 加载态 ──
  if (loading) {
    return (
      <div className="app">
        <header className="app-header"><h1>{isEdit ? '编辑检查表' : '新建检查表'}</h1></header>
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  // ── 错误态 ──
  if (error && !templateDetail) {
    return (
      <div className="app">
        <header className="app-header"><h1>{isEdit ? '编辑检查表' : '新建检查表'}</h1></header>
        <main className="app-main">
          <p className="text-[oklch(0.55_0.23_25)]">{error}</p>
          <Link to="/pretrade-check/checks" className="text-sm text-[oklch(0.55_0.25_280)] hover:underline">返回检查列表</Link>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center justify-between">
          <div>
            <h1>盘前打分</h1>
            <p className="app-subtitle">
              {templateDetail ? templateDetail.name : '选择模版开始检查'}
              {selectedInstrument?.symbol && <span className="font-mono ml-2 text-[var(--brand)]">{selectedInstrument.symbol}</span>}
            </p>
          </div>
        </div>
      </header>

      <main className="app-main">
        {/* 创建模式：模版选择 */}
        {!isEdit && (
          <div className="rounded-lg bg-[var(--surface)] p-5 w-full">
            {templates.length > 0 ? (<>
              <label className="text-sm font-medium text-[var(--foreground)] block mb-2">
                选择检查模版 <span className="text-[oklch(0.55_0.23_25)]">*</span>
              </label>
              <select
                value={selectedTemplateId}
                onChange={e => { setError(null); setSelectedTemplateId(e.target.value) }}
                className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
              >
                {templates.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </>) : (
              <div className="text-center py-4">
                <p className="text-sm text-[var(--muted)] mb-3">暂无可用模版，请先创建模版</p>
                <Link
                  to="/pretrade-check/templates/create"
                  className="inline-block px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm font-medium no-underline hover:bg-[oklch(0.40_0.20_280)] transition-colors"
                >
                  创建模版
                </Link>
              </div>
            )}
          </div>
        )}

        {/* 编辑模式：显示模版名 */}
        {isEdit && templateDetail && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 w-full">
            <div className="text-xs text-[var(--muted)] uppercase tracking-[0.05em] font-semibold mb-1">检查模版</div>
            <div className="text-sm font-medium">{templateDetail.name}</div>
          </div>
        )}

        {/* 标的名称选择 */}
        {templateDetail && (
          <div className="rounded-lg bg-[var(--surface)] p-5 w-full">
            <label className="text-sm font-medium text-[var(--foreground)] block mb-2">标的名称 <span className="text-[oklch(0.55_0.23_25)]">*</span></label>
            <Command shouldFilter={false} className="overflow-visible rounded-lg border border-[var(--border)] bg-[var(--bg)] transition-all focus-within:border-[oklch(0.55_0.25_280)] focus-within:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)]">
              <CommandInput
                placeholder="搜索标的名称..."
                value={searchQuery}
                onValueChange={handleSearch}
              />
              {searchResults.length > 0 && (
                <CommandList>
                  {searchResults.map(item => (
                    <CommandItem
                      key={item.id}
                      value={item.name}
                      onSelect={() => handleSymbolSelect(item)}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span>{item.name}</span>
                        <span className="text-xs text-[var(--muted)] font-mono ml-2">{item.symbol}</span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandList>
              )}
            </Command>
            {mounted && recentSymbols.length > 0 && !searchQuery && (
              <div className="flex items-center gap-1.5 flex-wrap" style={{ marginTop: '10px' }}>
                <span className="text-[10px] text-[var(--muted)] shrink-0">最近：</span>
                {recentSymbols.map(item => (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={async () => {
                      setSearchQuery(item.name)
                      // 从搜索获取完整的 instrument 数据（含 UUID），确保保存时 instrument_id 有效
                      const results = await fetchInstruments(item.symbol || item.name).catch(() => [])
                      const match = results.find(r => r.symbol === item.symbol || r.name === item.name)
                      setSelectedInstrument(match ?? { id: '', exchange: '', symbol: item.symbol, name: item.name, market_type: '', instrument_type: '' })
                      saveRecentSymbol({ symbol: item.symbol, name: item.name })
                      setRecentSymbols(getRecentSymbols())
                    }}
                    className={`px-2 py-0.5 rounded text-xs font-mono transition-colors bg-transparent cursor-pointer ${
                      item.symbol === selectedInstrument?.symbol
                        ? 'text-[oklch(0.55_0.25_280)] border border-[oklch(0.55_0.25_280/0.3)]'
                        : 'text-[var(--muted)] border border-transparent hover:border-[var(--border)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 评分与建议区域 */}
        {templateDetail && currentItems.length > 0 && (
          <>
            {/* 建议卡片 */}
            {statusMeta && (
              <div className={`rounded-lg border p-4 w-full ${
                statusMeta.type === 'success'
                  ? 'border-[oklch(0.50_0.20_150/0.3)] bg-[oklch(0.50_0.20_150/0.05)]'
                  : statusMeta.type === 'info'
                  ? 'border-[oklch(0.55_0.25_280/0.3)] bg-[oklch(0.55_0.25_280/0.05)]'
                  : statusMeta.type === 'warning'
                  ? 'border-[oklch(0.70_0.20_80/0.3)] bg-[oklch(0.70_0.20_80/0.05)]'
                  : 'border-[oklch(0.55_0.23_25/0.3)] bg-[oklch(0.55_0.23_25/0.05)]'
              }`}>
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                    statusMeta.type === 'success'
                      ? 'bg-[oklch(0.50_0.20_150/0.15)] text-[oklch(0.50_0.20_150)]'
                      : statusMeta.type === 'info'
                      ? 'bg-[oklch(0.55_0.25_280/0.15)] text-[oklch(0.55_0.25_280)]'
                      : statusMeta.type === 'warning'
                      ? 'bg-[oklch(0.70_0.20_80/0.15)] text-[oklch(0.70_0.20_80)]'
                      : 'bg-[oklch(0.55_0.23_25/0.15)] text-[oklch(0.55_0.23_25)]'
                  }`}>
                    {statusMeta.rank}
                  </span>
                  <span className={`text-sm font-mono tabular-nums font-semibold leading-none ${
                    statusMeta.type === 'success' ? 'text-[oklch(0.50_0.20_150)]' : 'text-[oklch(0.55_0.23_25)]'
                  }`}>
                    {totalScore}/100
                  </span>
                </div>
                <p className="text-sm text-[var(--foreground)] leading-relaxed">{statusMeta.text}</p>
              </div>
            )}

            {/* 按分类展示检查项 */}
            {categories.map(cat => (
              <div key={cat.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden w-full">
                <div className="px-5 py-3 border-b border-[var(--border)] bg-[var(--bg)] flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--foreground)]">{cat.label}</span>
                  <span className="text-xs text-[var(--muted)] font-mono tabular-nums">
                    {(() => {
                      const cs = perCategory.get(cat.id)
                      return cs ? `${cs.earned}/${cs.max}` : '0/0'
                    })()}
                  </span>
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {cat.items.map(item => {
                    const answer = answers.get(item.id)
                    return (
                      <div key={item.id} className="px-5 py-3.5">
                        {/* 标题行 */}
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-[var(--foreground)]">{item.title || item.label}</span>
                              {item.required && (
                                <span className="text-[10px] text-[oklch(0.55_0.23_25)] font-medium">必填</span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--muted)] mt-0.5">{item.description}</p>
                          </div>
                        </div>

                        {/* 交互区域 */}
                        {item.type === 'check' ? (
                          <button
                            type="button"
                            onClick={() => setChecked(item.id, !(answer?.checked ?? false))}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer select-none ${
                              answer?.checked
                                ? 'bg-[oklch(0.50_0.20_150/0.1)] text-[oklch(0.50_0.20_150)] border border-[oklch(0.50_0.20_150/0.3)]'
                                : 'bg-[var(--surface-alt)] text-[var(--muted)] border border-transparent hover:border-[var(--border)] hover:text-[var(--foreground)]'
                            }`}
                          >
                            <span className={`h-4 w-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                              answer?.checked
                                ? 'border-[oklch(0.50_0.20_150)] bg-[oklch(0.50_0.20_150)]'
                                : 'border-[var(--border)]'
                            }`}>
                              {answer?.checked && <span className="h-2 w-2 rounded-sm bg-white" />}
                            </span>
                            {answer?.checked ? '已通过' : '未通过'}
                          </button>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {item.options?.map(opt => {
                              const isSelected = answer?.score_value === opt.value
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => setScoreValue(item.id, opt.value)}
                                  className={`inline-flex items-center gap-[5px] px-3 py-1.5 rounded-md text-xs transition-all cursor-pointer select-none ${
                                    isSelected
                                      ? 'bg-[oklch(0.55_0.25_280/0.1)] text-[oklch(0.55_0.25_280)] border border-[oklch(0.55_0.25_280/0.3)]'
                                      : 'bg-[var(--surface-alt)] text-[var(--muted)] border border-transparent hover:border-[var(--border)] hover:text-[var(--foreground)]'
                                  }`}
                                >
                                  <span className={`inline-flex items-center justify-center w-[12px] h-[12px] rounded-full border-2 shrink-0 transition-colors ${
                                    isSelected
                                      ? 'border-[oklch(0.55_0.25_280)]'
                                      : 'border-[var(--border)]'
                                  }`}>
                                    {isSelected && <span className="w-[5px] h-[5px] rounded-full bg-[oklch(0.55_0.25_280)]" />}
                                  </span>
                                  <span>{opt.label}</span>
                                  <span className="opacity-60">({opt.value})</span>
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}

            {/* 提交按钮 */}
            {error && <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>}
            <div className="flex items-center gap-3 pb-6">
              <button
                type="button"
                onClick={handleSave}
                disabled={submitting}
                className="px-5 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm font-medium disabled:opacity-50 hover:bg-[oklch(0.40_0.20_280)] transition-colors cursor-pointer"
              >
                {submitting ? '保存中...' : isEdit ? '保存修改' : '创建检查表'}
              </button>
            </div>
          </>
        )}

        {/* 已选择模版但无检查项 */}
        {templateDetail && currentItems.length === 0 && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center w-full">
            <p className="text-[var(--muted)]">该模版没有检查项</p>
          </div>
        )}
      </main>
    </div>
  )
}

export default PretradeCheckFormPage
