import { useEffect, useState, useMemo, useCallback } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import {
  fetchRoundTrips,
  fetchTemplates,
  fetchTemplate,
  createSummary,
  fetchSummary,
  type RoundTrip,
  type SummaryTemplate,
  type SummaryFieldDef,
} from './summary-api'
import { getFieldEditor } from './fieldTypeRegistry'

/**
 * 字段默认值（用于初始化作答）。
 *
 * @param type - 字段类型
 * @returns 该类型的空值
 */
const defaultValueFor = (type: string): unknown =>
  type === 'tags' || type === 'multi-select' ? [] : type === 'number' || type === 'score' ? 0 : ''

/**
 * 写总结页。
 *
 * 交易员选择已结算 RoundTrip + 模板，按字段作答并提交（后端 upsert）。
 */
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
        setRoundTrips(rts)
        setTemplates(tmpls)
        if (editSummaryId) {
          return fetchSummary(editSummaryId)
            .then((s) => {
              setSelectedRtId(s.round_trip_id)
              setSelectedTplId(s.template_id ?? '')
              setAnswers(s.answers ?? {})
            })
            .catch(() => {})
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [editSummaryId])

  useEffect(() => {
    if (selectedTplId) {
      setTemplateDetail(null)
      // 编辑模式：answers 已在加载 summary 时设好，沿用已填值，不重置
      const resetAnswers = !editSummaryId
      fetchTemplate(selectedTplId)
        .then((t) => {
          setTemplateDetail(t)
          if (resetAnswers) {
            const init: Record<string, unknown> = {}
            for (const f of t.fields) init[f.id] = defaultValueFor(f.type)
            setAnswers(init)
          }
        })
        .catch(() => setError('加载模板失败'))
    }
  }, [selectedTplId, editSummaryId])

  const setAnswer = useCallback((fid: string, v: unknown) => {
    setAnswers((prev) => ({ ...prev, [fid]: v }))
  }, [])

  const incomplete = useMemo(() => {
    if (!templateDetail) return []
    return templateDetail.fields.filter((f) =>
      f.required && (
        answers[f.id] == null ||
        answers[f.id] === '' ||
        (Array.isArray(answers[f.id]) && (answers[f.id] as unknown[]).length === 0)
      ),
    )
  }, [templateDetail, answers])

  const handleSave = async () => {
    if (!selectedRtId) { setError('请选择一笔交易'); return }
    if (!selectedTplId) { setError('请选择模板'); return }
    if (incomplete.length > 0) {
      setError(`请完成必填项: ${incomplete.map((f) => f.label).join('、')}`)
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await createSummary({ round_trip_id: selectedRtId, template_id: selectedTplId, answers })
      navigate('/summary')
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
      <header className="app-header"><h1>写总结</h1></header>
      <main className="app-main space-y-3">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>}
        {roundTrips.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)]">暂无已结算交易（RoundTrip）</p>
          </div>
        ) : (
            <>
              {editSummaryId ? (
                <div className="rounded-lg bg-[var(--surface)]">
                  <label className="text-sm font-medium block mb-2">交易</label>
                  <p className="text-sm text-[var(--foreground)]">
                    {(() => {
                      const rt = roundTrips.find((r) => r.id === selectedRtId)
                      if (!rt) return '—'
                      return `${rt.symbol || rt.instrument_name} · ${rt.side === 'long' ? '多' : '空'} · PnL ${rt.net_pnl ?? '—'}`
                    })()}
                  </p>
                </div>
              ) : (
                <div className="rounded-lg bg-[var(--surface)]">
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
              )}
            <div className="rounded-lg bg-[var(--surface)]">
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
                <div key={f.id} className="rounded-lg bg-[var(--surface)]">
                  <div className="text-sm font-medium mb-2">
                    {f.label}
                    {f.required && <span className="text-[oklch(0.55_0.23_25)] ml-1">*</span>}
                  </div>
                  <Editor field={f} value={answers[f.id]} onChange={(v) => setAnswer(f.id, v)} />
                </div>
              )
            })}
            <div className="flex gap-3 pb-6">
              <button onClick={handleSave} disabled={submitting}
                className="px-5 py-2 rounded bg-[var(--brand)] text-white text-sm font-medium disabled:opacity-50 hover:opacity-90 cursor-pointer">
                {submitting ? '保存中...' : '保存总结'}
              </button>
              <Link to="/summary" className="px-5 py-2 rounded text-sm text-[var(--muted)] hover:text-[var(--foreground)] no-underline">
                取消
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

export default RoundTripSummaryFormPage
