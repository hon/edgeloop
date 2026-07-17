import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchSummaries, fetchTemplates, type SummaryRecord, type SummaryTemplate } from './summary-api'

/**
 * 历史总结列表页。
 *
 * 展示所有总结（模板名 + RoundTrip symbol + 提交时间），提供查看/编辑入口。
 */
const SummaryListPage = () => {
  const [summaries, setSummaries] = useState<SummaryRecord[]>([])
  const [templates, setTemplates] = useState<SummaryTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([fetchSummaries().catch(() => []), fetchTemplates().catch(() => [])])
      .then(([sums, tmpls]) => {
        setSummaries(sums)
        setTemplates(tmpls)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const templateName = (tplId?: string | null) =>
    templates.find((t) => t.id === tplId)?.name ?? '未知模板'

  if (loading) {
    return (
      <div className="app">
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center justify-between w-full">
          <h1>交易总结</h1>
          <Link to="/summary/write" className="px-4 py-2 rounded bg-[var(--brand)] text-white text-sm font-medium no-underline hover:opacity-90 transition-opacity">
            写总结
          </Link>
        </div>
      </header>
      <main className="app-main">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)] mb-3">{error}</p>}
        {summaries.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)]">暂无总结，点击右上角写总结</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {summaries.map((s) => (
              <div key={s.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-[var(--foreground)]">{templateName(s.template_id)}</div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">
                    提交于 {s.created_at ? new Date(s.created_at).toLocaleString() : '—'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/summary/${s.id}`} className="px-3 py-1.5 rounded text-xs bg-[var(--surface-alt)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--brand)] no-underline">
                    查看
                  </Link>
                  <Link to={`/summary/write?summaryId=${s.id}`} className="px-3 py-1.5 rounded text-xs bg-[var(--surface-alt)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--brand)] no-underline">
                    编辑
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

export default SummaryListPage
