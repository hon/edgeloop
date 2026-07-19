import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  TableView,
  registerColumnType,
  isColumnTypeRegistered,
  type ColumnSchema,
  type CellRenderer,
  type CellFormatter,
} from '@hon/edgeloop/grid-engine'
import { fetchChecks, deleteCheck, type PretradeCheck } from './pretrade-api'
import { formatExchangeTimeStr } from '../../data/exchange-time'

const statusColor: Record<string, string> = {
  passed: 'text-[oklch(0.50_0.20_150)] bg-[oklch(0.50_0.20_150/0.1)]',
  failed: 'text-[oklch(0.55_0.23_25)] bg-[oklch(0.55_0.23_25/0.1)]',
  error: 'text-[oklch(0.55_0.23_25)] bg-[oklch(0.55_0.23_25/0.15)]',
  pending: 'text-[var(--muted)] bg-[var(--surface-alt)]',
}

const PretradeCheckListPage = () => {
  const [checks, setChecks] = useState<PretradeCheck[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchChecks()
      .then(setChecks)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (!isColumnTypeRegistered('check-status')) {
    registerColumnType({
      type: 'check-status',
      renderer: ((_value, row) => {
        const meta = row.status_meta as { type?: string; rank?: string; text?: string } | undefined
        const type = meta?.type || (row.status as string)
        const rank = meta?.rank
        const text = meta?.text
        if (!meta) {
          const colorClass = statusColor[type] || statusColor.pending
          return <span className={`inline-block text-xs px-2 py-0.5 rounded-full ${colorClass}`}>{type}</span>
        }
        const rankColor = type === 'success' ? 'text-[oklch(0.50_0.20_150)] bg-[oklch(0.50_0.20_150/0.15)]'
          : type === 'info' ? 'text-[oklch(0.55_0.25_280)] bg-[oklch(0.55_0.25_280/0.15)]'
          : type === 'warning' ? 'text-[oklch(0.70_0.20_80)] bg-[oklch(0.70_0.20_80/0.15)]'
          : 'text-[oklch(0.55_0.23_25)] bg-[oklch(0.55_0.23_25/0.15)]'
        return (
          <div className="flex items-center gap-2">
            <span className={`inline-block text-xs font-semibold px-1.5 py-0.5 rounded ${rankColor}`}>{rank}</span>
            <span className="text-xs text-[var(--foreground)] truncate max-w-[200px]" title={text}>{text}</span>
          </div>
        )
      }) as CellRenderer,
      editor: () => null,
      formatter: ((_value, row) => {
        const meta = (row as Record<string, unknown>).status_meta as { rank?: string; text?: string } | undefined
        return meta ? `${meta.rank || ''} ${meta.text || ''}`.trim() : String((row as Record<string, unknown>).status)
      }) as CellFormatter,
    })
  }

  if (!isColumnTypeRegistered('check-score')) {
    registerColumnType({
      type: 'check-score',
      renderer: ((value) => {
        const score = value as number | undefined
        if (score === undefined) return <span className="text-[var(--muted)]">—</span>
        const color = score >= 60 ? 'text-[oklch(0.50_0.20_150)]' : 'text-[oklch(0.55_0.23_25)]'
        return <span className={`text-sm font-medium ${color}`}>{score}/100</span>
      }) as CellRenderer,
      editor: () => null,
      formatter: ((value) => value != null ? `${value}/100` : '—') as CellFormatter,
    })
  }

  if (!isColumnTypeRegistered('check-date')) {
    registerColumnType({
      type: 'check-date',
      renderer: ((value) => {
        const ts = value as number
        return <span className="text-[var(--muted)] text-xs">{formatExchangeTimeStr(ts)}</span>
      }) as CellRenderer,
      editor: () => null,
      formatter: ((value) => value ? formatExchangeTimeStr(value as number) : '') as CellFormatter,
    })
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此检查记录？')) return
    try {
      await deleteCheck(id)
      fetchChecks().then(setChecks).catch(() => {})
    } catch {
      alert('删除失败')
    }
  }

  if (!isColumnTypeRegistered('check-actions')) {
    registerColumnType({
      type: 'check-actions',
      renderer: ((_value, row) => {
        const id = row.id as string
        return (
          <div className="flex gap-3">
            <Link to={`/pretrade-check/checks/${id}/edit`} className="text-[oklch(0.55_0.25_280)] hover:underline text-xs">编辑</Link>
            <Link to={`/pretrade-check/checks/${id}`} className="text-[var(--muted)] hover:underline text-xs">详情</Link>
            <button type="button" onClick={() => handleDelete(id)} className="text-[oklch(0.55_0.23_25)] hover:underline text-xs cursor-pointer">删除</button>
          </div>
        )
      }) as CellRenderer,
      editor: () => null,
      formatter: (() => '') as CellFormatter,
    })
  }

  // ponytail: template_name 从 template JSONB 中提取，列表列直接用自定义渲染
  if (!isColumnTypeRegistered('check-template')) {
    registerColumnType({
      type: 'check-template',
      renderer: ((_value, row) => {
        const tpl = (row.template as { name?: string }) ?? {}
        return <span className="text-sm">{tpl.name || '—'}</span>
      }) as CellRenderer,
      editor: () => null,
      formatter: ((_value, row) => {
        const tpl = (row as Record<string, unknown>).template as { name?: string } | undefined
        return tpl?.name || ''
      }) as CellFormatter,
    })
  }

  const columns: ColumnSchema[] = [
    { id: 'instrument_name', title: '标的', type: 'string', width: 140, sortable: true },
    { id: 'template_name', title: '模版', type: 'string', width: 180, sortable: true },
    { id: 'status', title: '状态', type: 'check-status', width: 100, sortable: true },
    { id: 'score', title: '综合评分', type: 'check-score', width: 100, sortable: true },
    { id: 'checked_at', title: '检查时间', type: 'check-date', width: 180, sortable: true },
    { id: 'actions', title: '操作', type: 'check-actions', width: 120, sortable: false, filterable: false },
  ]

  if (loading) {
    return (
      <div className="app">
        <header className="app-header"><h1>检查列表</h1></header>
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center justify-between">
          <div>
            <h1>检查列表</h1>
            <p className="app-subtitle">盘前检查历史记录，每次交易前的检查结果存档</p>
          </div>
          <Link to="/pretrade-check/checks/create" className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm no-underline hover:bg-[oklch(0.40_0.20_280)] transition-colors">
            + 新建检查表
          </Link>
        </div>
      </header>
      <main className="app-main">
        {checks.length === 0 ? (
          <div className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)]">暂无检查记录</p>
          </div>
        ) : (
          <TableView<PretradeCheck>
            rows={checks}
            columns={columns}
            className="w-full"
          />
        )}
      </main>
    </div>
  )
}

export default PretradeCheckListPage
