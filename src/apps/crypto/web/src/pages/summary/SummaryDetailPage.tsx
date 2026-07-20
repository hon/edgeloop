import { useEffect, useState, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  fetchSummary,
  fetchTemplate,
  fetchRoundTrips,
  type SummaryRecord,
  type SummaryFieldDef,
  type RoundTrip,
} from './summary-api'
import { getFieldViewer } from './fieldTypeRegistry'
import { getSymbolName } from '../../data/symbol-map'

/**
 * 总结详情页。
 *
 * 优先使用 summary 的 template_snapshot 渲染（防漂移），无快照时回退当前模板定义。
 */
const SummaryDetailPage = () => {
  const { id } = useParams<{ id: string }>()
  const [summary, setSummary] = useState<SummaryRecord | null>(null)
  const [fields, setFields] = useState<SummaryFieldDef[]>([])
  const [roundTrip, setRoundTrip] = useState<RoundTrip | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    fetchSummary(id)
      .then(async (s) => {
        setSummary(s)
        // 防漂移：优先快照
        const snapshot = s.template_snapshot as SummaryFieldDef[] | null | undefined
        if (snapshot && snapshot.length > 0) {
          setFields(snapshot)
        } else if (s.template_id) {
          // 回退当前模板
          const tpl = await fetchTemplate(s.template_id).catch(() => null)
          setFields(tpl?.fields ?? [])
        } else {
          setFields([])
        }
        // 关联 RoundTrip 标的
        if (s.round_trip_id) {
          const rts = await fetchRoundTrips().catch(() => [])
          setRoundTrip(rts.find((r) => r.id === s.round_trip_id) ?? null)
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [id])

  const answers = useMemo(() => summary?.answers ?? {}, [summary])

  if (loading) {
    return (
      <div className="app">
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  if (error && !summary) {
    return (
      <div className="app">
        <main className="app-main">
          <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>
          <Link to="/summary" className="text-sm text-[var(--brand)] hover:underline">返回列表</Link>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center justify-between w-full">
          <h1>总结详情</h1>
          <Link to="/summary" className="text-sm text-[var(--brand)] hover:underline">返回列表</Link>
        </div>
      </header>
      <main className="app-main space-y-3">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-sm font-medium mb-1">{roundTrip?.instrument_name ?? getSymbolName(roundTrip?.symbol ?? '')}</div>
          <div className="text-xs text-[var(--muted)] font-['SF_Mono','Fira_Code',monospace]">{roundTrip?.symbol ?? '—'}</div>
        </div>
        {fields.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)]">该总结无字段定义</p>
          </div>
        ) : (
          fields.map((f) => {
            const Viewer = getFieldViewer(f.type)
            return (
              <div key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="text-sm font-medium mb-2">{f.label}</div>
                <Viewer field={f} value={answers[f.id]} />
              </div>
            )
          })
        )}
      </main>
    </div>
  )
}

export default SummaryDetailPage
