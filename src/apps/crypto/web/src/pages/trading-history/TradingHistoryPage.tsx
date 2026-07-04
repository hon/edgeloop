import { useState, useMemo, useCallback } from 'react'
import {
  TableView,
  useGridEngine,
  registerColumnType,
  isColumnTypeRegistered,
  type ColumnSchema,
  type GridSchema,
  type CellRenderer,
  type CellFormatter,
  type CellSorter,
} from '@hon/edgeloop/grid-engine'
import { mockTradeData } from '../../data/trades'
import type { TradeRecord, TradeSide } from '../../data/types'

// ── 自定义列类型注册 ──

const textSorter: CellSorter = (a, b) => String(a).localeCompare(String(b))

if (!isColumnTypeRegistered('trade-time')) {
  registerColumnType({
    type: 'trade-time',
    renderer: ((_value, row) => {
      const d = row.date as string
      const t = row.time as string
      if (!d || !t) return ''
      const [y, m, day] = d.split('-')
      const entry = `${Number(y)}/${Number(m)}/${Number(day)} ${t}`
      const exitDate = row.exitDate as string | undefined
      const exitTime = row.exitTime as string | undefined
      if (!exitDate || !exitTime) return `${entry} ↔ —`
      if (exitDate === d) return `${entry} ↔ ${exitTime}`
      const [, em, ed] = exitDate.split('-')
      return `${entry} ↔ ${Number(em)}/${Number(ed)} ${exitTime}`
    }) as CellRenderer,
    editor: () => <input type="text" />,
    formatter: ((value) => String(value ?? '')) as CellFormatter,
    sorter: textSorter,
  })
}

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
    editor: () => <input type="text" />,
    formatter: ((value, row) => `${row.name} ${row.symbol}`) as CellFormatter,
    sorter: textSorter,
  })
}

// ── 列定义 ──

const columns: ColumnSchema[] = [
  { id: 'tradeTime', title: '交易时间', type: 'trade-time', width: 180, sortable: true,
    description: '交易执行的日期和具体时间' },
  { id: 'target',    title: '标的',    type: 'target-asset', width: 130, sortable: true,
    description: '交易品种的股票名称和代码' },
  { id: 'side',      title: '方向',    type: 'direction', width: 80,  sortable: true,
    description: '做多或做空' },
  { id: 'price',     title: '价格',    type: 'price',     width: 110, sortable: true,
    description: '成交价格（元）' },
  { id: 'qty',       title: '数量',    type: 'number',    width: 80,  sortable: true,
    description: '成交数量（股）' },
  { id: 'amount',    title: '成交额',  type: 'price',     width: 120, sortable: true,
    description: '成交总金额（元）' },
  { id: 'fee',       title: '手续费',  type: 'price',     width: 110, sortable: true,
    description: '交易产生的佣金和税费' },
  { id: 'pnl',       title: '盈亏',    type: 'price',     width: 110, sortable: true,
    description: '已实现盈亏，含手续费。正值盈利，负值亏损' },
  { id: 'status',    title: '状态',    type: 'tag',       width: 90,  sortable: true,
    description: 'open=持仓中 / closed=已平仓 / partial=部分平仓' },
]

const schema: GridSchema<TradeRecord> = {
  id: 'trading-history',
  name: '历史交易记录',
  columns,
  views: [
    { id: 'default', name: '默认', type: 'table' },
  ],
}

const PAGE_SIZE = 10

const TradingHistoryPage = () => {
  // ── useGridEngine 完整通路 ──
  const { engine, rows } = useGridEngine<TradeRecord>(schema, {
    dataFetcher: () => Promise.resolve(mockTradeData),
  })

  const [search, setSearch] = useState('')
  const [sideFilter, setSideFilter] = useState<'all' | TradeSide>('all')
  const [page, setPage] = useState(1)

  // 页面级搜索/筛选（在 engine rows 之上叠加）
  const filtered = useMemo(() => {
    let result = rows
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(t => t.symbol.toLowerCase().includes(q) || t.name.includes(q))
    }
    if (sideFilter !== 'all') {
      result = result.filter(t => t.side === sideFilter)
    }
    return result
  }, [rows, search, sideFilter])

  // 分页
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pagedRows = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) as TradeRecord[],
    [filtered, page],
  )

  const handleSearch = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value)
    setPage(1)
  }, [])

  const handleSideFilter = useCallback((side: 'all' | TradeSide) => {
    setSideFilter(side)
    setPage(1)
  }, [])

  return (
    <div className="app">
      <header className="app-header">
        <h1>历史交易记录</h1>
      </header>

      <main className="app-main">
        {/* 工具栏 */}
        <div className="flex items-center justify-between p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center gap-2">
            {/* 搜索框 */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded border border-[var(--border)] bg-[var(--bg)] focus-within:border-[var(--brand)] transition-all">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[var(--muted)]">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="搜索代码/名称..."
                value={search}
                onChange={handleSearch}
                className="border-none bg-transparent text-sm text-[var(--foreground)] outline-none w-[180px] font-['SF_Mono','Fira_Code',monospace] placeholder:text-[var(--muted)]"
              />
            </div>
          </div>

          {/* 方向筛选 */}
          <div className="flex gap-2">
            {(['all', 'long', 'short'] as const).map(s => (
              <button
                key={s}
                onClick={() => handleSideFilter(s)}
                className={`px-3 py-1.5 text-xs rounded border cursor-pointer transition-all ${
                  sideFilter === s
                    ? 'border-[oklch(0.55_0.20_280_/0.3)] bg-[oklch(0.55_0.20_280_/0.12)] text-[var(--brand)]'
                    : 'border-[var(--border)] bg-transparent text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--muted-foreground)]'
                }`}
              >
                {s === 'all' ? '全部' : s === 'long' ? '做多' : '做空'}
              </button>
            ))}
          </div>
        </div>

        {/* 表格 */}
        <TableView<TradeRecord>
          rows={pagedRows}
          columns={columns}
          engine={engine}
          className="w-full"
          wrapperClassName="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
        />

        {/* 分页 */}
        <div className="flex items-center justify-between px-6 py-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <span className="text-xs text-[var(--muted)] font-['SF_Mono','Fira_Code',monospace]">
            显示 {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, filtered.length)} / 共 {filtered.length} 笔交易
          </span>
          <div className="flex gap-1">
            <PageButton label="‹" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} />
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
              <PageButton key={p} label={String(p)} onClick={() => setPage(p)} active={page === p} />
            ))}
            <PageButton label="›" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} />
          </div>
        </div>
      </main>
    </div>
  )
}

const PageButton = ({ label, onClick, active, disabled }: {
  label: string; onClick: () => void; active?: boolean; disabled?: boolean
}) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={`w-8 h-8 flex items-center justify-center border rounded text-xs font-['SF_Mono','Fira_Code',monospace] cursor-pointer transition-all ${
      active
        ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
        : disabled
          ? 'border-[var(--border)] bg-transparent text-[var(--muted)] opacity-40 cursor-not-allowed'
          : 'border-[var(--border)] bg-transparent text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--foreground)]'
    }`}
  >
    {label}
  </button>
)

export default TradingHistoryPage
