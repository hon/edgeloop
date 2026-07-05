import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { fetchStrategy, updateStrategy } from './strategies-api'

const statusOptions = [
  { value: 'draft', label: '草稿' },
  { value: 'active', label: '运行中' },
  { value: 'inactive', label: '已停止' },
]

const StrategyEditPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState('draft')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!id) {
      setError('策略 ID 缺失')
      setLoading(false)
      return
    }
    fetchStrategy(id)
      .then(s => {
        setName(s.name)
        setDescription(s.description ?? '')
        setStatus(s.status)
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [id])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('策略名称不能为空')
      return
    }
    if (!id) return
    setError(null)
    setSubmitting(true)
    try {
      await updateStrategy(id, { name: name.trim(), description: description.trim() || undefined, status })
      navigate('/strategies')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '更新失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="app">
        <header className="app-header"><h1>编辑策略</h1></header>
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  if (error) {
    return (
      <div className="app">
        <header className="app-header"><h1>编辑策略</h1></header>
        <main className="app-main">
          <p className="text-[oklch(0.55_0.23_25)] mb-4">{error}</p>
          <Link to="/strategies" className="px-4 py-2 rounded border border-[var(--border)] text-sm no-underline text-[var(--foreground)]">
            返回策略列表
          </Link>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>编辑策略</h1>
      </header>
      <main className="app-main">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 max-w-[640px]">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">
                策略名称 <span className="text-[oklch(0.55_0.23_25)]">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">描述</label>
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                rows={3}
                className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none resize-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">状态</label>
              <select
                value={status}
                onChange={e => setStatus(e.target.value)}
                className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
              >
                {statusOptions.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>

            {error && (
              <p className="text-sm text-[oklch(0.55_0.23_25)]">{error}</p>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm disabled:opacity-50 hover:bg-[oklch(0.40_0.20_280)] transition-colors"
              >
                {submitting ? '保存中...' : '保存'}
              </button>
              <Link to="/strategies" className="px-4 py-2 rounded border border-[var(--border)] text-sm no-underline text-[var(--foreground)] hover:bg-[var(--bg)] transition-colors">
                取消
              </Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}

export default StrategyEditPage
