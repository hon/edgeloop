import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { createStrategy } from './strategies-api'

const statusOptions = [
  { value: 'draft', label: '草稿' },
  { value: 'active', label: '运行中' },
  { value: 'inactive', label: '已停止' },
]

const StrategyCreatePage = () => {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState('draft')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('策略名称不能为空')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await createStrategy({ name: name.trim(), description: description.trim() || undefined, status })
      navigate('/strategies')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '创建失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>添加策略</h1>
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
                placeholder="输入策略名称"
                className="px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg)] text-sm outline-none focus:border-[oklch(0.55_0.25_280)] focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)] transition-all"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--foreground)]">描述</label>
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="策略描述（可选）"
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
                {submitting ? '创建中...' : '创建策略'}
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

export default StrategyCreatePage
