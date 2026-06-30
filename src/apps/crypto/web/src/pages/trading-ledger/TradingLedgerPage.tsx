import { useState, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { TableView, type ColumnSchema } from '@hon/edgeloop/grid-engine'
import { mockTradeData, filterByMonth } from '../../data/trades'
import type { TradeRecord } from '../../data/types'

const columns: ColumnSchema[] = [
  { id: 'time',   title: '时间',   type: 'text',      width: 100, sortable: true },
  { id: 'symbol', title: '品种',   type: 'symbol',    width: 130, sortable: true },
  { id: 'name',   title: '名称',   type: 'text',      width: 100, sortable: true },
  { id: 'side',   title: '方向',   type: 'direction', width: 80,  sortable: true },
  { id: 'price',  title: '价格',   type: 'price',     width: 110, sortable: true, align: 'right' },
  { id: 'qty',    title: '数量',   type: 'number',    width: 80,  sortable: true, align: 'right' },
  { id: 'amount', title: '成交额', type: 'price',     width: 120, sortable: true, align: 'right' },
  { id: 'fee',    title: '手续费', type: 'price',     width: 110, sortable: true, align: 'right' },
  { id: 'pnl',    title: '盈亏',   type: 'price',     width: 110, sortable: true, align: 'right' },
  { id: 'status', title: '状态',   type: 'tag',       width: 90,  sortable: true },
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
        <div className="flex items-center gap-3">
          <Link to="/trading-journal" className="text-sm text-[var(--muted)] hover:text-[var(--brand)] no-underline">← 返回</Link>
          <h1>交易台账</h1>
        </div>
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
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <TableView<TradeRecord>
            rows={filteredRows}
            columns={columns}
            className="w-full"
          />
          {filteredRows.length === 0 && (
            <div className="text-center py-10 text-sm text-[var(--muted)]">暂无数据</div>
          )}
        </div>

        {/* 增加记录按钮 */}
        <button className="w-full py-3 rounded-lg border border-dashed border-[var(--brand)] bg-[var(--brand-soft)] text-sm font-medium text-[var(--brand)] cursor-pointer hover:bg-[oklch(0.55_0.20_280_/0.2)] transition-all">
          + 增加记录
        </button>
      </main>
    </div>
  )
}

export default TradingLedgerPage
