import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  TableView,
  registerColumnType,
  isColumnTypeRegistered,
  type ColumnSchema,
  type CellRenderer,
  type CellFormatter,
} from '@hon/edgeloop/grid-engine'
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

  if (!isColumnTypeRegistered('strategy-status')) {
    registerColumnType({
      type: 'strategy-status',
      renderer: ((_value, row) => {
        const status = row.status as string
        return (
          <span className="inline-flex items-center gap-1.5 text-xs">
            <span className={`w-1.5 h-1.5 rounded-full ${statusColors[status] || statusColors.draft}`} />
            {statusLabels[status] || status}
          </span>
        )
      }) as CellRenderer,
      editor: () => null,
      formatter: ((value) => statusLabels[value as string] || String(value)) as CellFormatter,
    })
  }

  if (!isColumnTypeRegistered('strategy-actions')) {
    registerColumnType({
      type: 'strategy-actions',
      renderer: ((_value, row) => {
        const id = row.strategy_id as string
        return (
          <Link to={`/strategies/${id}/edit`} className="text-[oklch(0.55_0.25_280)] hover:underline text-xs">编辑</Link>
        )
      }) as CellRenderer,
      editor: () => null,
      formatter: (() => '') as CellFormatter,
    })
  }

  const enrichedStrategies = useMemo(() =>
    strategies.map(s => ({
      ...s,
      _displayDescription: s.detail_description ? s.detail_description.slice(0, 60) : '—',
    })),
    [strategies],
  )

  const columns: ColumnSchema[] = [
    { id: 'name', title: '名称', type: 'text', width: 180, sortable: true },
    { id: '_displayDescription', title: '详细说明', type: 'text', width: 300 },
    { id: 'status', title: '状态', type: 'strategy-status', width: 120, sortable: true },
    { id: 'actions', title: '操作', type: 'strategy-actions', width: 80, sortable: false, filterable: false },
  ]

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
        {enrichedStrategies.length === 0 ? (
          <div className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)] mb-4">暂无策略</p>
            <Link to="/strategies/create" className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm no-underline">
              添加第一个策略
            </Link>
          </div>
        ) : (
          <TableView<Strategy>
            rows={enrichedStrategies}
            columns={columns}
            className="w-full"
          />
        )}
      </main>
    </div>
  )
}

export default StrategyListPage
