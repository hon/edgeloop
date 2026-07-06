import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchStrategies, type Strategy } from './strategies-api'

/** 状态标签配色 */
const statusColors: Record<string, string> = {
  active: 'bg-[oklch(0.60_0.18_150)]',
  inactive: 'bg-[var(--muted)]',
  draft: 'bg-[oklch(0.70_0.20_80)]',
}

const statusLabels: Record<string, string> = {
  active: '运行中',
  inactive: '已停止',
  draft: '草稿',
}

const StrategyListPage = () => {
  const [strategies, setStrategies] = useState<Strategy[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchStrategies()
      .then(setStrategies)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="app">
        <header className="app-header"><h1>策略管理</h1></header>
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  if (error) {
    return (
      <div className="app">
        <header className="app-header"><h1>策略管理</h1></header>
        <main className="app-main">
          <p className="text-[oklch(0.55_0.23_25)]">加载失败: {error}</p>
          <button onClick={() => window.location.reload()} className="mt-4 px-4 py-2 rounded bg-[var(--brand)] text-white text-sm">重试</button>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center justify-between">
          <div>
            <h1>策略管理</h1>
            <p className="app-subtitle">管理交易策略，配置运行参数</p>
          </div>
          <Link to="/strategies/create" className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm no-underline hover:bg-[oklch(0.40_0.20_280)] transition-colors">
            + 新建策略
          </Link>
        </div>
      </header>
      <main className="app-main">
        {strategies.length === 0 ? (
          <div className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)] mb-4">暂无策略</p>
            <Link to="/strategies/create" className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm no-underline">
              添加第一个策略
            </Link>
          </div>
        ) : (
          <div className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left">
                  <th className="px-4 py-3 font-semibold text-[var(--muted)] text-[11px] uppercase tracking-[0.05em]">名称</th>
                  <th className="px-4 py-3 font-semibold text-[var(--muted)] text-[11px] uppercase tracking-[0.05em]">详细说明</th>
                  <th className="px-4 py-3 font-semibold text-[var(--muted)] text-[11px] uppercase tracking-[0.05em]">状态</th>
                  <th className="px-4 py-3 font-semibold text-[var(--muted)] text-[11px] uppercase tracking-[0.05em]">操作</th>
                </tr>
              </thead>
              <tbody>
                {strategies.map(s => (
                  <tr key={s.strategy_id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--bg)] transition-colors">
                    <td className="px-4 py-3 font-medium">{s.name}</td>
                    <td className="px-4 py-3 text-[var(--muted)]">{s.detail_description ? s.detail_description.slice(0, 60) : '—'}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <span className={`w-1.5 h-1.5 rounded-full ${statusColors[s.status] || statusColors.draft}`} />
                        {statusLabels[s.status] || s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/strategies/${s.strategy_id}/edit`} className="text-[oklch(0.55_0.25_280)] hover:underline text-xs">
                        编辑
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  )
}

export default StrategyListPage
