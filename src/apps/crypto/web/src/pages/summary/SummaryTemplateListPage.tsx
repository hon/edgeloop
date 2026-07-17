import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchTemplates, deleteTemplate, type SummaryTemplate } from './summary-api'

/**
 * 总结模板列表页。
 *
 * 展示用户所有总结模板，提供新建/编辑/删除入口。
 */
const SummaryTemplateListPage = () => {
  const [templates, setTemplates] = useState<SummaryTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchTemplates()
      .then(setTemplates)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const handleDelete = async (id: string) => {
    if (!confirm('确认删除该模板？')) return
    await deleteTemplate(id)
    setTemplates((prev) => prev.filter((t) => t.id !== id))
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
      <header className="app-header">
        <div className="flex items-center justify-between w-full">
          <h1>总结模板</h1>
          <Link to="/summary/templates/create" className="px-4 py-2 rounded bg-[var(--brand)] text-white text-sm font-medium no-underline hover:opacity-90 transition-opacity">
            新建模板
          </Link>
        </div>
      </header>
      <main className="app-main">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)] mb-3">{error}</p>}
        {templates.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)]">暂无模板，点击右上角新建</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {templates.map((t) => (
              <div key={t.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-[var(--foreground)]">{t.name}</div>
                  <div className="text-xs text-[var(--muted)] mt-0.5">{t.fields.length} 个字段 · {t.description || '无描述'}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/summary/templates/${t.id}/edit`} className="px-3 py-1.5 rounded text-xs bg-[var(--surface-alt)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--brand)] no-underline">
                    编辑
                  </Link>
                  <button onClick={() => handleDelete(t.id)} className="px-3 py-1.5 rounded text-xs bg-[oklch(0.55_0.23_25/0.1)] text-[oklch(0.55_0.23_25)] border border-[oklch(0.55_0.23_25/0.3)] hover:bg-[oklch(0.55_0.23_25/0.15)] cursor-pointer">
                    删除
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

export default SummaryTemplateListPage
