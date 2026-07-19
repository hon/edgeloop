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
import {
  fetchSummaries,
  fetchTemplates,
  fetchRoundTrips,
  type SummaryRecord,
  type SummaryTemplate,
  type RoundTrip,
} from './summary-api'
import { getSymbolName } from '../../data/symbol-map'
import { formatExchangeTimeStr } from '../../data/exchange-time'

/**
 * 历史总结列表页。
 *
 * 以 GridEngine TableView 表格呈现交易员所有总结（对齐模版列表页范式），
 * 列为 RoundTrip symbol / 模板名 / 提交时间 / 操作（查看+编辑）。
 */
const SummaryListPage = () => {
  const [summaries, setSummaries] = useState<SummaryRecord[]>([])
  const [templates, setTemplates] = useState<SummaryTemplate[]>([])
  const [roundTripMap, setRoundTripMap] = useState<Map<string, RoundTrip>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      fetchSummaries().catch(() => []),
      fetchTemplates().catch(() => []),
      fetchRoundTrips().catch(() => []),
    ])
      .then(([sums, tmpls, rts]) => {
        setSummaries(sums)
        setTemplates(tmpls)
        setRoundTripMap(new Map(rts.map((r) => [r.id, r])))
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const templateName = (tplId?: string | null) =>
    templates.find((t) => t.id === tplId)?.name ?? '未知模板'

  // ponytail: target-asset 已在 ledger 页注册(模块级单例); 此处守卫确保独立访问 /summary 也能渲染。
  // 后续若有第 3 个使用者, 应提取到共享注册模块避免两处复制。
  if (!isColumnTypeRegistered('target-asset')) {
    registerColumnType({
      type: 'target-asset',
      renderer: ((_value, row) => (
        <div style={{ lineHeight: '1.4' }}>
          <div>{row.name as string}</div>
          <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: "'SF Mono','Fira Code',monospace" }}>
            {row.symbol as string}
          </div>
        </div>
      )) as CellRenderer,
      editor: () => null,
      formatter: ((_value, row) => `${row!.name} ${row!.symbol}`) as CellFormatter,
    })
  }

  if (!isColumnTypeRegistered('summary-list-actions')) {
    registerColumnType({
      type: 'summary-list-actions',
      renderer: ((_value, row) => {
        const id = row.id as string
        return (
          <div className="flex gap-3">
            <Link to={`/summary/${id}`} className="text-[oklch(0.55_0.25_280)] hover:underline text-xs">查看</Link>
            <Link to={`/summary/${id}/edit`} className="text-[oklch(0.55_0.25_280)] hover:underline text-xs">编辑</Link>
          </div>
        )
      }) as CellRenderer,
      editor: () => null,
      formatter: (() => '') as CellFormatter,
    })
  }

  const enrichedSummaries = useMemo(
    () =>
      summaries.map((s) => {
        const rt = roundTripMap.get(s.round_trip_id)
        return {
          ...s,
          symbol: rt?.symbol || '—',
          name: getSymbolName(rt?.symbol ?? ''),
          template_name: templateName(s.template_id),
          created_at_display: s.created_at ? formatExchangeTimeStr(s.created_at) : '—',
        }
      }),
    [summaries, roundTripMap],
  )

  const columns: ColumnSchema[] = [
    { id: 'target', title: '标的', type: 'target-asset', width: 200, sortable: true },
    { id: 'template_name', title: '模板名', type: 'text', width: 200, sortable: true },
    { id: 'created_at_display', title: '提交时间', type: 'datetime', width: 200, sortable: true },
    { id: 'actions', title: '操作', type: 'summary-list-actions', width: 140, sortable: false, filterable: false },
  ]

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
          <Link to="/summary/create" className="px-4 py-2 rounded bg-[var(--brand)] text-white text-sm font-medium no-underline hover:opacity-90 transition-opacity">
            写总结
          </Link>
        </div>
      </header>
      <main className="app-main">
        {error && <p className="text-sm text-[oklch(0.55_0.23_25)] mb-3">{error}</p>}
        {enrichedSummaries.length === 0 ? (
          <div className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)] mb-4">暂无总结，点击右上角写总结</p>
            <Link to="/summary/create" className="px-4 py-2 rounded bg-[var(--brand)] text-white text-sm no-underline hover:opacity-90 transition-opacity">
              写总结
            </Link>
          </div>
        ) : (
          <TableView<SummaryRecord & { symbol: string; template_name: string; created_at_display: string }>
            rows={enrichedSummaries}
            columns={columns}
            className="w-full"
          />
        )}
      </main>
    </div>
  )
}

export default SummaryListPage
