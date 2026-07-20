import { useState, useCallback, useEffect } from 'react'
import { CalendarIcon } from 'lucide-react'
import {
  TableView,
  registerColumnType,
  isColumnTypeRegistered,
  type ColumnSchema,
  type CellRenderer,
  type CellFormatter,
  type CellSorter,
} from '@hon/edgeloop/grid-engine'
import { Popover, PopoverTrigger, PopoverContent, Calendar } from '@hon/edgeloop/shared-ui'
import { getSymbolName } from '../../data/symbol-map'
import { formatExchangeTime } from '../../data/exchange-time'
import { useTimePref } from '../../data/useTimePref'
import type { TradeRecord } from '../../data/types'
import { triggerArchiveSync } from '../../api/archive-sync'
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/toggle-group'

const textSorter: CellSorter = (a, b) => String(a).localeCompare(String(b))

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
    editor: (({ value, onChange }) => (
      <input
        type="text"
        defaultValue={String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
      />
    )),
    formatter: ((_value, row) => `${row!.name} ${row!.symbol}`) as CellFormatter,
    sorter: textSorter,
  })
}

function TradeTimeEditor({
  initEntryDate, initEntryTime, initExitDate, initExitTime, onChange,
}: {
  initEntryDate: string; initEntryTime: string
  initExitDate?: string; initExitTime?: string
  onChange: (v: unknown) => void
}) {
  const [ed, setEd] = useState(initEntryDate)
  const [et, setEt] = useState(initEntryTime)
  const [xd, setXd] = useState(initExitDate ?? '')
  const [xt, setXt] = useState(initExitTime ?? '')

  const commit = (updates: Record<string, string>) => {
    const next = { date: ed, time: et, exitDate: xd, exitTime: xt, ...updates }
    onChange(next)
    if (updates.date !== undefined) setEd(updates.date)
    if (updates.time !== undefined) setEt(updates.time)
    if (updates.exitDate !== undefined) setXd(updates.exitDate)
    if (updates.exitTime !== undefined) setXt(updates.exitTime)
  }

  const parseDate = (s: string) => s ? new Date(s + 'T00:00:00') : undefined
  const fmtDate = (d: Date | undefined) => d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : ''

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: 4 }}>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 13 }}>
        <span style={{ color: 'var(--muted)', fontWeight: 500, width: 14 }}>开</span>
        <Popover>
          <PopoverTrigger asChild>
            <button type="button"
              className="flex items-center gap-1 h-7 px-2 rounded border border-[var(--border)] bg-transparent text-xs cursor-pointer hover:border-[var(--brand)] transition-colors min-w-[108px]"
            >
              <CalendarIcon size={13} />
              {ed || '选择日期'}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={parseDate(ed)}
              onSelect={(d) => commit({ date: fmtDate(d), time: et })}
            />
          </PopoverContent>
        </Popover>
        <input type="time" defaultValue={et.slice(0, 5)}
          className="h-7 px-2 rounded border border-[var(--border)] bg-transparent text-xs outline-none focus:border-[var(--brand)] transition-colors"
          style={{ width: 85, color: 'inherit' }}
          onChange={(e) => commit({ date: ed, time: e.target.value + ':00' })}
        />
      </div>
      <div style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 13 }}>
        <span style={{ color: 'var(--muted)', fontWeight: 500, width: 14 }}>平</span>
        <Popover>
          <PopoverTrigger asChild>
            <button type="button"
              className="flex items-center gap-1 h-7 px-2 rounded border border-[var(--border)] bg-transparent text-xs cursor-pointer hover:border-[var(--brand)] transition-colors min-w-[108px]"
            >
              <CalendarIcon size={13} />
              {xd || '选择日期'}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={parseDate(xd)}
              onSelect={(d) => commit({ exitDate: fmtDate(d), exitTime: xt })}
            />
          </PopoverContent>
        </Popover>
        <input type="time" defaultValue={xt?.slice(0, 5)}
          className="h-7 px-2 rounded border border-[var(--border)] bg-transparent text-xs outline-none focus:border-[var(--brand)] transition-colors"
          style={{ width: 85, color: 'inherit' }}
          onChange={(e) => commit({ exitDate: xd, exitTime: e.target.value + ':00' })}
        />
      </div>
    </div>
  )
}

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
        <ToggleGroup type="single" defaultValue={String(value ?? 'long')} onValueChange={(v) => v && onChange(v)}>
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
      const suffix = (row.tzSuffix as string) || ''
      if (!d || !t) return ''
      const entry = `${d} ${t}${suffix ? ` ${suffix}` : ''}`
      const xd = row.exitDate as string | undefined
      const xt = row.exitTime as string | undefined
      if (!xd || !xt) return entry
      if (xd === d) return `${entry} ↔ ${xt}${suffix ? ` ${suffix}` : ''}`
      return `${entry} ↔ ${xd} ${xt}${suffix ? ` ${suffix}` : ''}`
    }) as CellRenderer,
    editor: (({ row, onChange }) => {
      const initEntryDate = row.date as string
      const initEntryTime = row.time as string
      const initExitDate = row.exitDate as string | undefined
      const initExitTime = row.exitTime as string | undefined
      return (
        <TradeTimeEditor
          initEntryDate={initEntryDate}
          initEntryTime={initEntryTime}
          initExitDate={initExitDate}
          initExitTime={initExitTime}
          onChange={onChange}
        />
      )
    }),
    formatter: ((value) => String(value ?? '')) as CellFormatter,
    sorter: textSorter,
  })
}

const columns: ColumnSchema[] = [
  { id: 'time',   title: '时间',   type: 'trade-time', width: 240, sortable: true, editable: true,
    description: '开仓 ↔ 平仓时间范围' },
  { id: 'target',  title: '标的',   type: 'target-asset', width: 150, sortable: true, editable: true,
    description: '品种代码 · 名称' },
  { id: 'side',   title: '方向',   type: 'direction', width: 80,  sortable: true, editable: true,
    description: '做多或做空' },
  { id: 'price',  title: '价格',   type: 'price',     width: 110, sortable: true, align: 'right', editable: true,
    description: '成交价格（元）' },
  { id: 'qty',    title: '数量',   type: 'number',    width: 80,  sortable: true, align: 'right', editable: true,
    description: '成交数量（股）' },
  { id: 'amount', title: '成交额', type: 'price',     width: 120, sortable: true, align: 'right',
    description: '成交总金额（元）' },
  { id: 'fee',    title: '手续费', type: 'price',     width: 110, sortable: true, align: 'right', editable: true,
    description: '交易产生的佣金和税费' },
  { id: 'pnl',    title: '盈亏',   type: 'price',     width: 110, sortable: true, align: 'right', editable: true,
    description: '已实现盈亏，含手续费。正值盈利，负值亏损' },
  { id: 'status', title: '状态',   type: 'tag',       width: 90,  sortable: true, editable: true,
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
  const [rows, setRows] = useState<TradeRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const { pref, setPref } = useTimePref()

  const goPrev = useCallback(() => {
    if (month === 1) { setYear(y => y - 1); setMonth(12) }
    else setMonth(m => m - 1)
  }, [month])

  const goNext = useCallback(() => {
    if (month === 12) { setYear(y => y + 1); setMonth(1) }
    else setMonth(m => m + 1)
  }, [month])

  const fetchFills = useCallback(async (y: number, m: number) => {
    triggerArchiveSync('fills') // best-effort 后台补齐成交明细（ADR-005 2D）
    setLoading(true)
    setError(null)
    setSyncing(false)
    const begin = new Date(y, m - 1, 1).getTime()
    const end = new Date(y, m, 0, 23, 59, 59, 999).getTime()
    const mapFill = (f: {
      instId: string; side: string; fillPx: string; fillQty: string
      fee: string; pnl: string; fillTime: number
    }): TradeRecord => {
      const { date, time, suffix } = formatExchangeTime(f.fillTime)
      return {
        time,
        tzSuffix: suffix,
        date,
        symbol: f.instId,
        name: getSymbolName(f.instId),
        side: f.side === 'buy' ? 'long' : 'short',
        price: parseFloat(f.fillPx),
        qty: parseFloat(f.fillQty),
        amount: parseFloat(f.fillPx) * parseFloat(f.fillQty),
        fee: Math.abs(parseFloat(f.fee)),
        pnl: parseFloat(f.pnl),
        status: 'closed' as const,
      }
    }
    try {
      // 主路径：读本地 PG 归档（ADR-005 Phase 3）
      const archiveRes = await fetch(`/api/archive/fills?exchange=OKX&begin=${begin}&end=${end}&limit=100`)
      if (archiveRes.ok) {
        const data = await archiveRes.json() as { fills: Array<{
          instId: string; side: string; fillPx: string; fillQty: string
          fee: string; pnl: string; fillTime: number
        }> }
        if (data.fills.length > 0) {
          setRows(data.fills.map(mapFill))
          return
        }
      }
      // 冷启动降级：归档空/不可用，回退实时 API（ADR-005 Phase 3 降级）
      setSyncing(true)
      const liveRes = await fetch(`/api/trade/fills?exchange=OKX&begin=${begin}&end=${end}&limit=100`)
      if (!liveRes.ok) throw new Error(`API error: ${liveRes.status}`)
      const liveData = await liveRes.json() as { fills: Array<{
        instId: string; side: string; fillPx: string; fillQty: string
        fee: string; pnl: string; fillTime: number
      }> }
      setRows(liveData.fills.map(mapFill))
      setSyncing(false) // 降级成功，清除"同步中"提示
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  const handleTimePrefChange = useCallback((next: 'utc' | 'local') => {
    setPref(next)
    void fetchFills(year, month)
  }, [fetchFills, setPref, year, month])

  useEffect(() => {
    fetchFills(year, month)
  }, [year, month, fetchFills])

  const handleCellChange = useCallback((rowIndex: number, columnId: string, value: unknown) => {
    setRows(prev => prev.map((r, i) => {
      if (i !== rowIndex) return r
      if (typeof value === 'object' && value !== null) return { ...r, ...value as Record<string, unknown> }
      return { ...r, [columnId]: value }
    }))
  }, [])

  const pad2 = (n: number) => String(n).padStart(2, '0')
  const handleAddRecord = useCallback(() => {
    const now = new Date()
    setRows(prev => [...prev, {
      time: `${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
      date: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`,
      symbol: '', name: '',
      side: 'long', price: 0, qty: 0, amount: 0, fee: 0, pnl: 0,
      status: 'open' as const,
    }])
  }, [])

  const maxReached = year > currentYear || (year === currentYear && month >= currentMonth)

  return (
    <div className="app">
      <header className="app-header">
        <h1>交易台账</h1>
        {loading && <span className="text-xs text-[var(--muted)] ml-3">加载中…</span>}
        {syncing && <span className="text-xs text-[var(--brand)] ml-3">同步中…（首次加载，正在补齐本地归档）</span>}
        {error && <span className="text-xs text-[var(--accent)] ml-3">错误: {error}</span>}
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
          <div className="flex items-center gap-4">
            <span className="text-xs text-[var(--muted)] hidden lg:inline">
              时间以 OKX 客户端时区（UTC+8）显示，与 OKX 客户端一致
            </span>
            <div className="flex gap-1">
              {(['utc', 'local'] as const).map(p => (
                <button
                  key={p}
                  onClick={() => handleTimePrefChange(p)}
                  className={`px-3 py-1.5 text-xs rounded border cursor-pointer transition-all ${
                    pref === p
                      ? 'border-[oklch(0.55_0.20_280_/0.3)] bg-[oklch(0.55_0.20_280_/0.12)] text-[var(--brand)]'
                      : 'border-[var(--border)] bg-transparent text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--muted-foreground)]'
                  }`}
                >
                  {p === 'utc' ? 'OKX (UTC+8)' : '本地'}
                </button>
              ))}
            </div>
            <span className="text-xs text-[var(--muted)] font-['SF_Mono','Fira_Code',monospace]">
              {rows.length} 笔交易
            </span>
          </div>
        </div>

        {/* TableView */}
        <TableView<TradeRecord>
          rows={rows}
          columns={columns}
          onCellChange={handleCellChange}
          className="w-full"
          wrapperClassName="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
        />

        {/* 增加记录按钮 */}
        <button
          onClick={handleAddRecord}
          className="px-4 py-2 rounded-lg border border-[var(--brand)] bg-[var(--brand)] text-sm font-medium text-white cursor-pointer hover:opacity-90 transition-all"
        >
          + 增加记录
        </button>
      </main>
    </div>
  )
}

export default TradingLedgerPage
