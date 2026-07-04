import { useState, useMemo, useCallback } from 'react'
import {
  TableView,
  registerColumnType,
  isColumnTypeRegistered,
  type ColumnSchema,
  type CellRenderer,
  type CellFormatter,
  type CellSorter,
} from '@hon/edgeloop/grid-engine'
import { mockTradeData, filterByMonth } from '../../data/trades'
import type { TradeRecord } from '../../data/types'
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group'

const textSorter: CellSorter = (a, b) => String(a).localeCompare(String(b))

if (!isColumnTypeRegistered('direction')) {
  registerColumnType({
    type: 'direction',
    renderer: ((_value, row) => {
      const v = row.side as string
      return (
        <span style={{
          color: v === 'long' ? 'var(--brand)' : '#f59e0b',
          fontWeight: 600,
          fontSize: 13,
        }}>
          {v === 'long' ? '多' : '空'}
        </span>
      )
    }) as CellRenderer,
    editor: (({ value, onChange }) => (
      <div style={{ padding: 4 }}>
        <ToggleGroup type="single" value={String(value)} onValueChange={(v) => v && onChange(v)}>
          <ToggleGroupItem value="long">多</ToggleGroupItem>
          <ToggleGroupItem value="short">空</ToggleGroupItem>
        </ToggleGroup>
      </div>
    )),
    formatter: ((value) => value === 'long' ? '多' : '空') as CellFormatter,
    sorter: textSorter,
  })
}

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
    editor: (({ value, onChange }) => (
      <input
        type="text"
        value={String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: '100%', border: 'none', outline: 'none', background: 'transparent', fontSize: 'inherit' }}
      />
    )),
    formatter: ((value) => String(value ?? '')) as CellFormatter,
    sorter: textSorter,
  })
}

const columns: ColumnSchema[] = [
  { id: 'time',   title: '时间',   type: 'trade-time', width: 180, sortable: true,
    description: '开仓 ↔ 平仓时间范围' },
  { id: 'symbol', title: '品种',   type: 'symbol',    width: 130, sortable: true,
    description: '股票代码' },
  { id: 'name',   title: '名称',   type: 'text',      width: 100, sortable: true,
    description: '股票名称' },
  { id: 'side',   title: '方向',   type: 'direction', width: 80,  sortable: true,
    description: '做多或做空' },
  { id: 'price',  title: '价格',   type: 'price',     width: 110, sortable: true, align: 'right',
    description: '成交价格（元）' },
  { id: 'qty',    title: '数量',   type: 'number',    width: 80,  sortable: true, align: 'right',
    description: '成交数量（股）' },
  { id: 'amount', title: '成交额', type: 'price',     width: 120, sortable: true, align: 'right',
    description: '成交总金额（元）' },
  { id: 'fee',    title: '手续费', type: 'price',     width: 110, sortable: true, align: 'right',
    description: '交易产生的佣金和税费' },
  { id: 'pnl',    title: '盈亏',   type: 'price',     width: 110, sortable: true, align: 'right',
    description: '已实现盈亏，含手续费。正值盈利，负值亏损' },
  { id: 'status', title: '状态',   type: 'tag',       width: 90,  sortable: true,
    description: 'open=持仓中 / closed=已平仓 / partial=部分平仓' },
]

const now = new Date()
const currentYear = now.getFullYear()
const currentMonth = now.getMonth() + 1 // 1-indexed

function formatMonth(y: number, m: number): string {
  return `${y}年${m}月`
}

const TradingLedgerPage = () => {
  const [year, setYear] = useState(currentYear)
  const [month, setMonth] = useState(currentMonth)

  // Filter data for the selected month
  const filteredRows = useMemo(
    () => filterByMonth(mockTradeData, year, month) as TradeRecord[],
    [year, month],
  )

  const goPrev = useCallback(() => {
    if (month === 1) { setYear(y => y - 1); setMonth(12) }
    else setMonth(m => m - 1)
  }, [month])

  const goNext = useCallback(() => {
    if (month === 12) { setYear(y => y + 1); setMonth(1) }
    else setMonth(m => m + 1)
  }, [month])

  // For mock data, all is in 2026-06, so disable next beyond that
  const maxReached = year > 2026 || (year === 2026 && month >= 6)

  return (
    <div className="app">
      <header className="app-header">
        <h1>交易台账</h1>
      </header>

      <main className="app-main">
        {/* 月份工具栏 */}
        <div className="flex items-center justify-between p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex items-center gap-3">
            <button
              onClick={goPrev}
              className="px-3 py-1.5 text-xs font-['SF_Mono','Fira_Code',monospace] border border-[var(--border)] rounded bg-transparent text-[var(--muted)] cursor-pointer hover:border-[var(--brand)] hover:text-[var(--foreground)] transition-all"
            >
              ‹ 上月
            </button>
            <span className="text-sm font-semibold text-[var(--foreground)]">
              {formatMonth(year, month)}
            </span>
            <button
              onClick={goNext}
              disabled={maxReached}
              className={`px-3 py-1.5 text-xs font-['SF_Mono','Fira_Code',monospace] border border-[var(--border)] rounded bg-transparent cursor-pointer transition-all ${
                maxReached
                  ? 'opacity-40 cursor-not-allowed text-[var(--muted)]'
                  : 'text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--foreground)]'
              }`}
            >
              下月 ›
            </button>
          </div>
          <span className="text-xs text-[var(--muted)] font-['SF_Mono','Fira_Code',monospace]">
            {filteredRows.length} 笔交易
          </span>
        </div>

        {/* TableView */}
        <TableView<TradeRecord>
          rows={filteredRows}
          columns={columns}
          className="w-full"
          wrapperClassName="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
        />

        {/* 增加记录按钮 */}
        <button className="w-full py-3 rounded-lg border border-dashed border-[var(--brand)] bg-[var(--brand-soft)] text-sm font-medium text-[var(--brand)] cursor-pointer hover:bg-[oklch(0.55_0.20_280_/0.2)] transition-all">
          + 增加记录
        </button>
      </main>
    </div>
  )
}

export default TradingLedgerPage
