import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  TableView,
  registerColumnType,
  isColumnTypeRegistered,
  type ColumnSchema,
  type CellRenderer,
  type CellFormatter,
} from '@hon/edgeloop-grid-engine'
import { fetchTemplates, deleteTemplate, type SummaryTemplate } from './summary-api'
import { fetchStrategies } from '../../api/strategies'

/**
 * 总结模板列表页。
 *
 * 以表格（grid-engine TableView）呈现用户所有总结模板，提供新建/编辑/删除入口。
 * 视觉与结构对齐盘前检查模板列表页。
 */
const SummaryTemplateListPage = () => {
  const [templates, setTemplates] = useState<SummaryTemplate[]>([])
  const [strategyMap, setStrategyMap] = useState<Map<string, string>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([fetchTemplates(), fetchStrategies().catch(() => [])])
      .then(([ts, ss]) => {
        setTemplates(ts)
        setStrategyMap(new Map(ss.map((s) => [s.strategy_id, s.name])))
      })
      .catch((err) => setError(err instanceof Error ? err.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [])

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`确定删除模版「${name}」？`)) return
    try {
      await deleteTemplate(id)
      setTemplates((prev) => prev.filter((t) => t.id !== id))
    } catch {
      setError('删除失败')
    }
  }

  if (!isColumnTypeRegistered('summary-actions')) {
    registerColumnType({
      type: 'summary-actions',
      renderer: ((_value, row) => {
        const id = row.id as string
        const name = row.name as string
        return (
          <div className="flex gap-3">
            <Link to={`/summary/templates/${id}/edit`} className="text-[oklch(0.55_0.25_280)] hover:underline text-xs">编辑</Link>
            <button onClick={() => handleDelete(id, name)} className="text-[oklch(0.55_0.23_25)] hover:underline text-xs bg-transparent border-0 cursor-pointer">删除</button>
          </div>
        )
      }) as CellRenderer,
      editor: () => null,
      formatter: (() => '') as CellFormatter,
    })
  }

  const enrichedTemplates = useMemo(() =>
    templates.map((t) => ({
      ...t,
      strategy_name: t.strategy_id ? (strategyMap.get(t.strategy_id) ?? '') : '',
      _fieldCount: `${t.fields.length} 个字段`,
    })),
    [templates, strategyMap],
  )

  const columns: ColumnSchema[] = [
    { id: 'name', title: '名称', type: 'text', width: 180, sortable: true },
    { id: 'strategy_name', title: '策略', type: 'text', width: 140, sortable: true },
    { id: 'description', title: '描述', type: 'text', width: 240 },
    { id: '_fieldCount', title: '字段数', type: 'text', width: 120, sortable: true },
    { id: 'actions', title: '操作', type: 'summary-actions', width: 120, sortable: false, filterable: false },
  ]

  if (loading) {
    return (
      <div className="app">
        <header className="app-header"><h1>模版列表</h1></header>
        <main className="app-main"><p className="text-[var(--muted)]">加载中...</p></main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center justify-between">
          <div>
            <h1>模版列表</h1>
            <p className="app-subtitle">总结模版管理，配置复盘字段</p>
          </div>
          <Link to="/summary/templates/create" className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm no-underline hover:bg-[oklch(0.40_0.20_280)] transition-colors">
            + 新建模版
          </Link>
        </div>
      </header>
      <main className="app-main">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)] mb-3">{error}</p>}
        {enrichedTemplates.length === 0 ? (
          <div className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)] mb-4">暂无模版</p>
            <Link to="/summary/templates/create" className="px-4 py-2 rounded bg-[oklch(0.55_0.25_280)] text-white text-sm no-underline">
              创建第一个模版
            </Link>
          </div>
        ) : (
          <TableView<SummaryTemplate>
            rows={enrichedTemplates}
            columns={columns}
            className="w-full"
          />
        )}
      </main>
    </div>
  )
}

export default SummaryTemplateListPage
