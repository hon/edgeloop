import { useEffect, useState, useMemo, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  fetchTemplates,
  fetchTemplate,
  fetchCheck,
  createCheck,
  updateCheck,
  type PretradeTemplate,
  type PretradeCheck,
  type CheckItem,
  type CheckResultItem,
} from './pretrade-api'

const RECENT_SYMBOLS_KEY = 'pretrade-recent-symbols'
const MAX_RECENT = 8

function getRecentSymbols(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SYMBOLS_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveRecentSymbol(symbol: string) {
  const existing = getRecentSymbols().filter(s => s !== symbol)
  const updated = [symbol, ...existing].slice(0, MAX_RECENT)
  localStorage.setItem(RECENT_SYMBOLS_KEY, JSON.stringify(updated))
}

const statusLabel: Record<string, string> = { passed: '通过', failed: '未通过', pending: '待检查' }

interface CategoryGroup {
  id: string
  label: string
  items: CheckItem[]
}

function groupByCategory(items: CheckItem[]): CategoryGroup[] {
  const map = new Map<string, CheckItem[]>()
  for (const item of items) {
    const cat = item.category || '未分类'
    const group = map.get(cat)
    if (group) { group.push(item) } else { map.set(cat, [item]) }
  }
  return Array.from(map.entries()).map(([label, items]) => ({ id: label, label, items }))
}

function calcScore(items: CheckItem[], answers: Map<string, CheckResultItem>): { total: number; status: 'passed' | 'failed' } {
  let sum = 0
  let count = 0
  for (const item of items) {
    const a = answers.get(item.id)
    if (!a) continue
    if (item.type === 'check') {
      sum += a.checked ? 100 : 0
      count++
    } else if (item.type === 'score' && a.score_value !== undefined) {
      sum += a.score_value
      count++
    }
  }
  const avg = count > 0 ? Math.round(sum / count) : 0
  return { total: avg, status: avg >= 60 ? 'passed' : 'failed' }
}

const PretradeCheckFormPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = !!id

  // 创建模式：模版列表 && 选中模版详情
  const [templates, setTemplates] = useState<PretradeTemplate[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [templateDetail, setTemplateDetail] = useState<PretradeTemplate | null>(null)

  // 编辑模式：已有检查记录
  const [existingCheck, setExistingCheck] = useState<PretradeCheck | null>(null)

  // 标的 && 作答
  const [instrumentId, setInstrumentId] = useState('')
  const [recentSymbols, setRecentSymbols] = useState<string[]>([])
  const [answers, setAnswers] = useState<Map<string, CheckResultItem>>(new Map())
  const [note, setNote] = useState('')

  // UI 状态
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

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
        setExistingCheck(check)
        setTemplates(tpls)
        setInstrumentId(check.instrument_id || '')
        setNote(check.note || '')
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
          const snapshot = check.template as { items?: CheckItem[]; suggestions?: unknown[]; name?: string }
          if (snapshot.items) {
            setTemplateDetail({
              id: check.template_id,
              name: snapshot.name || '未知模版',
              description: '',
              items: snapshot.items,
              suggestions: snapshot.suggestions || [],
              created_at: check.created_at,
              updated_at: check.checked_at,
            })
          }
        }
        setLoading(false)
      })
    } else {
      // 创建模式：加载模版列表
      fetchTemplates()
        .then(setTemplates)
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

  const categories = useMemo(() => groupByCategory(currentItems), [currentItems])

  // ── 评分计算 ──
  const { total: totalScore, status: computedStatus } = useMemo(
    () => calcScore(currentItems, answers),
    [currentItems, answers],
  )

  // ── 建议匹配 ──
  const suggestion = useMemo(() => {
    if (!templateDetail?.suggestions?.length) return null
    const sorted = [...templateDetail.suggestions].sort((a, b) => b.score - a.score)
    for (const s of sorted) {
      if (totalScore >= s.score) return s
    }
    return sorted[sorted.length - 1] || null
  }, [templateDetail, totalScore])

  // ── 必填项检查 ──
  const incompleteRequired = useMemo(() => {
    return currentItems.filter(item => {
      if (!item.required) return false
      const a = answers.get(item.id)
      if (item.type === 'check') return !a?.checked
      return false
    })
  }, [currentItems, answers])

  const handleSymbolConfirm = (value: string) => {
    const trimmed = value.trim().toUpperCase()
    if (!trimmed) return
    setInstrumentId(trimmed)
    saveRecentSymbol(trimmed)
    setRecentSymbols(getRecentSymbols())
  }

  const handleSave = async () => {
    if (incompleteRequired.length > 0) {
      setError(`请完成所有必填项（${incompleteRequired.map(i => i.label).join('、')}）`)
      return
    }
    if (!selectedTemplateId) {
      setError('请先选择模版')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      const payload = {
        answers: Array.from(answers.values()),
        score: totalScore,
        status: computedStatus,
        note: note.trim(),
      }

      if (isEdit && id) {
        await updateCheck(id, payload)
      } else {
        await createCheck({
          template_id: selectedTemplateId,
          instrument_id: instrumentId || null,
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
            <h1>{isEdit ? '编辑检查表' : '新建检查表'}</h1>
            <p className="app-subtitle">
              {templateDetail ? templateDetail.name : '选择模版开始检查'}
              {instrumentId && <span className="font-mono ml-2 text-[var(--brand)]">{instrumentId}</span>}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* 综合评分 badge */}
            {templateDetail && (
              <span className={`font-mono text-sm tabular-nums px-3 py-1 rounded-full border ${
                computedStatus === 'passed'
                  ? 'text-[oklch(0.50_0.20_150)] border-[oklch(0.50_0.20_150/0.3)] bg-[oklch(0.50_0.20_150/0.08)]'
                  : computedStatus === 'failed'
                  ? 'text-[oklch(0.55_0.23_25)] border-[oklch(0.55_0.23_25/0.3)] bg-[oklch(0.55_0.23_25/0.08)]'
                  : 'text-[var(--muted)] border-[var(--border)]'
              }`}>
                {totalScore}/100
              </span>
            )}
            <Link to="/pretrade-check/checks" className="px-3 py-2 rounded border border-[var(--border)] text-sm no-underline text-[var(--foreground)] hover:bg-[var(--bg)] transition-colors">
              取消
            </Link>
          </div>
        </div>
      </header>

      <main className="app-main">
        {/* 创建模式：模版选择 */}
        {!isEdit && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 w-full">
            <label className="text-sm font-medium text-[var(--foreground)] block mb-2">
              选择检查模版 <span className="text-[oklch(0.55_0.23_25)]">*</span>
            </label>
            <select
              value={selectedTemplateId}
              onChange={e => { setError(null); setSelectedTemplateId(e.target.value) }}
              className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
            >
              <option value="">-- 请选择模版 --</option>
              {templates.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        )}

        {/* 编辑模式：显示模版名 */}
        {isEdit && templateDetail && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 w-full">
            <div className="text-xs text-[var(--muted)] uppercase tracking-[0.05em] font-semibold mb-1">检查模版</div>
            <div className="text-sm font-medium">{templateDetail.name}</div>
          </div>
        )}

        {/* 标的符号输入 */}
        {templateDetail && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 w-full">
            <label className="text-sm font-medium text-[var(--foreground)] block mb-2">标的符号</label>
            <input
              type="text"
              value={instrumentId}
              onChange={e => setInstrumentId(e.target.value)}
              onBlur={e => handleSymbolConfirm(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSymbolConfirm((e.target as HTMLInputElement).value) }}
              placeholder="输入标的，如 BTCUSDT、ETHUSDT ..."
              className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm font-mono outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
            />
            {mounted && recentSymbols.length > 0 && (
              <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] text-[var(--muted)] shrink-0">最近：</span>
                {recentSymbols.map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => { setInstrumentId(s); saveRecentSymbol(s); setRecentSymbols(getRecentSymbols()) }}
                    className={`px-2 py-0.5 rounded text-xs font-mono transition-colors bg-transparent cursor-pointer ${
                      s === instrumentId
                        ? 'text-[oklch(0.55_0.25_280)] border border-[oklch(0.55_0.25_280/0.3)]'
                        : 'text-[var(--muted)] border border-transparent hover:border-[var(--border)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 评分与建议区域 */}
        {templateDetail && currentItems.length > 0 && (
          <>
            {/* 综合评分进度条 */}
            <div className="w-full">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-[var(--muted)] uppercase tracking-[0.05em]">综合评分</span>
                <span className={`text-sm font-mono tabular-nums ${
                  computedStatus === 'passed' ? 'text-[oklch(0.50_0.20_150)]' : 'text-[oklch(0.55_0.23_25)]'
                }`}>
                  {totalScore}/100
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--surface-alt)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    computedStatus === 'passed' ? 'bg-[oklch(0.50_0.20_150)]' : 'bg-[oklch(0.55_0.23_25)]'
                  }`}
                  style={{ width: `${totalScore}%` }}
                />
              </div>
            </div>

            {/* 建议卡片 */}
            {suggestion && (
              <div className={`rounded-lg border p-4 w-full ${
                totalScore >= 80
                  ? 'border-[oklch(0.50_0.20_150/0.2)] bg-[oklch(0.50_0.20_150/0.05)]'
                  : totalScore >= 60
                  ? 'border-[oklch(0.70_0.20_80/0.2)] bg-[oklch(0.70_0.20_80/0.05)]'
                  : totalScore >= 40
                  ? 'border-[oklch(0.55_0.23_25/0.2)] bg-[oklch(0.55_0.23_25/0.05)]'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              }`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                    totalScore >= 80
                      ? 'bg-[oklch(0.50_0.20_150/0.15)] text-[oklch(0.50_0.20_150)]'
                      : totalScore >= 60
                      ? 'bg-[oklch(0.70_0.20_80/0.15)] text-[oklch(0.70_0.20_80)]'
                      : totalScore >= 40
                      ? 'bg-[oklch(0.55_0.23_25/0.15)] text-[oklch(0.55_0.23_25)]'
                      : 'bg-[var(--surface-alt)] text-[var(--muted)]'
                  }`}>
                    {suggestion.label}
                  </span>
                  <span className="text-[10px] text-[var(--muted)]">≥ {suggestion.score} 分</span>
                </div>
                <p className="text-sm text-[var(--foreground)] leading-relaxed">{suggestion.description}</p>
              </div>
            )}

            {/* 按分类展示检查项 */}
            {categories.map(cat => (
              <div key={cat.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden w-full">
                <div className="px-5 py-3 border-b border-[var(--border)] bg-[var(--bg)] flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--foreground)]">{cat.label}</span>
                  <span className="text-xs text-[var(--muted)] font-mono tabular-nums">
                    {cat.items.filter(i => {
                      const a = answers.get(i.id)
                      if (i.type === 'check') return a?.checked
                      return a?.checked
                    }).length}/{cat.items.length}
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
                              <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                item.type === 'check'
                                  ? 'text-[oklch(0.50_0.20_200)] bg-[oklch(0.50_0.20_200/0.1)]'
                                  : 'text-[oklch(0.50_0.20_40)] bg-[oklch(0.50_0.20_40/0.1)]'
                              }`}>
                                {item.type === 'check' ? '勾选' : '打分'}
                              </span>
                              <span className="text-sm font-medium text-[var(--foreground)]">{item.label}</span>
                              {item.required && (
                                <span className="text-[10px] text-[oklch(0.55_0.23_25)] font-medium">必填</span>
                              )}
                            </div>
                            {item.description && (
                              <p className="text-xs text-[var(--muted)] mt-0.5">{item.description}</p>
                            )}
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
                                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer select-none ${
                                    isSelected
                                      ? 'bg-[oklch(0.55_0.25_280/0.1)] text-[oklch(0.55_0.25_280)] border border-[oklch(0.55_0.25_280/0.3)]'
                                      : 'bg-[var(--surface-alt)] text-[var(--muted)] border border-transparent hover:border-[var(--border)] hover:text-[var(--foreground)]'
                                  }`}
                                >
                                  {opt.label}
                                  <span className="ml-1.5 opacity-60">({opt.value})</span>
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

            {/* 备注 */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 w-full">
              <label className="text-sm font-medium text-[var(--foreground)] block mb-2">备注</label>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="其他需要记录的信息（可选）"
                rows={3}
                className="w-full px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all resize-none"
              />
            </div>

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
              <Link to="/pretrade-check/checks" className="px-4 py-2 rounded border border-[var(--border)] text-sm no-underline text-[var(--foreground)] hover:bg-[var(--bg)] transition-colors">
                取消
              </Link>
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
