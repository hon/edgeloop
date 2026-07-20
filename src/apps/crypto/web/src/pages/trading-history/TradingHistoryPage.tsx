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
import { getSymbolName } from '../../data/symbol-map'
import { formatExchangeTime } from '../../data/exchange-time'
import { useTimePref } from '../../data/useTimePref'
import type { TradeRecord } from '../../data/types'
import { triggerArchiveSync } from '../../api/archive-sync'

// ── 自定义列类型注册 ──

const textSorter: CellSorter = (a, b) => String(a).localeCompare(String(b))

if (!isColumnTypeRegistered('trade-time')) {
  registerColumnType({
    type: 'trade-time',
    renderer: ((_value, row) => {
      const d = row.date as string
      const t = row.time as string
      const suffix = (row.tzSuffix as string) || ''
      if (!d || !t) return ''
      const [y, m, day] = d.split('-')
      const entry = `${Number(y)}/${Number(m)}/${Number(day)} ${t}${suffix ? ` ${suffix}` : ''}`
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
    formatter: ((_value, row) => `${row!.name} ${row!.symbol}`) as CellFormatter,
    sorter: textSorter,
  })
}

if (!isColumnTypeRegistered('history-direction')) {
  registerColumnType({
    type: 'history-direction',
    renderer: ((_value, row) => {
      const label = row.side as string
      // 开仓 → 亮色，平仓 → 柔和色
      const color = label.includes('开多') ? '#22c55e'
        : label.includes('平多') ? '#f59e0b'
        : label.includes('开空') ? '#ef4444'
        : label.includes('平空') ? '#3b82f6'
        : label.includes('多') ? '#22c55e'
        : '#ef4444'
      return <span style={{ color }}>{label}</span>
    }) as CellRenderer,
    editor: () => <input type="text" />,
    formatter: ((value) => String(value ?? '')) as CellFormatter,
    sorter: textSorter,
  })
}

if (!isColumnTypeRegistered('crypto-price')) {
  registerColumnType({
    type: 'crypto-price',
    renderer: ((value) => {
      const n = Number(value)
      const cls = n >= 0 ? 'grid-cell-price-positive' : 'grid-cell-price-negative'
      return <span className={cls}>{fmtCryptoPrice(n)}</span>
    }) as CellRenderer,
    editor: () => <input type="number" step="any" />,
    formatter: ((value) => fmtCryptoPrice(Number(value))) as CellFormatter,
    sorter: (a, b) => Number(a) - Number(b),
  })
}

// ponytail: 根据价格量级自适应小数位，<1 用 6 位，<100 用 4 位
function fmtCryptoPrice(n: number): string {
  if (Number.isNaN(n)) return ''
  const abs = Math.abs(n)
  if (abs === 0) return '0'
  if (abs < 1) return n.toFixed(6)
  if (abs < 100) return n.toFixed(4)
  return n.toFixed(2)
}

// ── 列定义 ──

const columns: ColumnSchema[] = [
  { id: 'tradeTime', title: '交易时间', type: 'trade-time', width: 180, sortable: true,
    description: '交易执行的日期和具体时间' },
  { id: 'target',    title: '标的',    type: 'target-asset', width: 130, sortable: true,
    description: '交易品种的股票名称和代码' },
  { id: 'side',      title: '方向',    type: 'history-direction', width: 100, sortable: true,
    description: '操作方向（买入开多/卖出平多/卖出开空/买入平空）' },
  { id: 'price',     title: '成交价',  type: 'crypto-price', width: 120, sortable: true,
    description: '成交价格（元）' },
  { id: 'qty',       title: '成交量',  type: 'number',    width: 90,  sortable: true,
    description: '成交数量（股）' },
  { id: 'amount',    title: '成交额',  type: 'crypto-price', width: 130, sortable: true,
    description: '成交总金额（元）' },
  { id: 'fee',       title: '手续费',  type: 'crypto-price', width: 120, sortable: true,
    description: '交易产生的佣金和税费' },
  { id: 'pnl',       title: '盈亏',    type: 'crypto-price', width: 120, sortable: true,
    description: '已实现盈亏，含手续费。正值盈利，负值亏损' },
  { id: 'status',    title: '订单状态', type: 'tag',       width: 100, sortable: true,
    description: '挂单中 / 部分成交 / 全部成交 / 已撤销 / MMP撤销' },
  { id: 'px',        title: '委托价',  type: 'crypto-price', width: 120, sortable: true,
    description: '委托价格（限价单专有，市价单为空）' },
  { id: 'category',  title: '订单类别', type: 'string',    width: 110, sortable: true,
    description: '订单类别，如 normal / twap / adl / mmp' },
  { id: 'lever',     title: '杠杆',    type: 'number',    width: 80,  sortable: true,
    description: '杠杆倍数（字符串解析）' },
  { id: 'exchange',  title: '交易所',  type: 'string',    width: 90,  sortable: true,
    description: '订单来源交易所，固定为 OKX' },
  { id: 'cancelReason', title: '撤单原因', type: 'string',  width: 120, sortable: true,
    description: '撤单原因（仅撤单类状态展示，其余为空）' },
  { id: 'orderId',   title: '平台ID',  type: 'string',    width: 170, sortable: true,
    description: '交易所订单 ID' },
]

const schema: GridSchema = {
  id: 'trading-history',
  name: '历史交易记录',
  columns,
  views: [
    { id: 'default', name: '默认', type: 'table' },
  ],
}

const PAGE_SIZE = 10

function fmtTime(ts: number | string) {
  const { date, time, suffix } = formatExchangeTime(ts)
  // 时间列数值与时区后缀分离：time 保持 HH:MM:SS，suffix 单独落 tzSuffix 字段由 renderer 拼接
  return { date, time, tzSuffix: suffix }
}

const OKX_STATUS_LABELS: Record<string, string> = {
  'live': '挂单中',
  'partially_filled': '部分成交',
  'filled': '全部成交',
  'canceled': '已撤销',
  'mmp_canceled': 'MMP 撤销',
  'failed': '失败',
}

export function actionLabel(side: string, posSide: string): string {
  if (posSide === 'long') {
    return side === 'buy' ? '买入开多' : '卖出平多'
  }
  if (posSide === 'short') {
    return side === 'sell' ? '卖出开空' : '买入平空'
  }
  // ponytail: net 模式或无 posSide 时退化为原始方向
  return side === 'buy' ? '买入' : '卖出'
}

/** OKX 历史订单的成交数量快照（fillSz）已存于本地归档，直接采用，不再实时聚合。 */

async function fetchOrdersHistory(onSyncing?: (syncing: boolean) => void): Promise<TradeRecord[]> {
  triggerArchiveSync('orders') // best-effort 后台补齐历史订单（ADR-005 2D）
  const now = new Date()
  const begin = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const end = now.getTime()
  const mapOrder = (o: {
    instId: string; side: string; posSide: string; orderId: string
    sz: string; fillSz: string; avgPx: string; state: string
    cTime: number; pnl: string; fillFee: string; fillFeeCcy: string
    px: string; category: string; lever: string; exchange: string
  }): TradeRecord => {
    const t = fmtTime(o.cTime)
    const sz = parseFloat(o.sz) || 0
    const qty = parseFloat(o.fillSz) || 0
    // OKX 将部分成交后剩余自动撤单也标记为 filled，需额外判断
    const status = (o.state === 'filled' && qty < sz) ? '部分成交' : (OKX_STATUS_LABELS[o.state] ?? o.state)
    return {
      ...t,
      orderId: o.orderId,
      symbol: o.instId,
      name: getSymbolName(o.instId),
      side: actionLabel(o.side, o.posSide),
      price: parseFloat(o.avgPx) || 0,
      qty,
      amount: (parseFloat(o.avgPx) || 0) * qty,
      fee: Math.abs(parseFloat(o.fillFee)) || 0,
      pnl: parseFloat(o.pnl) || 0,
      status,
      px: parseFloat(o.px) || 0,
      category: o.category || '—',
      lever: Number(o.lever) || 0,
      exchange: o.exchange || '—',
      cancelReason: cancelReasonLabel(o.state),
    }
  }
  // 主路径：读本地 PG 归档（ADR-005 Phase 3）
  const archiveRes = await fetch(`/api/archive/orders?exchange=OKX&begin=${begin}&end=${end}&limit=100`)
  if (archiveRes.ok) {
    const data = await archiveRes.json() as { orders: Array<{
      instId: string; side: string; posSide: string; orderId: string
      sz: string; fillSz: string; avgPx: string; state: string
      cTime: number; pnl: string; fillFee: string; fillFeeCcy: string
      px: string; category: string; lever: string; exchange: string
    }> }
    if (data.orders.length > 0) {
      return data.orders.map(mapOrder)
    }
  }
  // 冷启动降级：归档空/不可用，回退实时 API（ADR-005 Phase 3 降级）
  onSyncing?.(true)
  const liveRes = await fetch(`/api/trade/orders-history?exchange=OKX&begin=${begin}&end=${end}&limit=100`)
  if (!liveRes.ok) throw new Error(`API error: ${liveRes.status}`)
  const liveData = await liveRes.json() as { orders: Array<{
    instId: string; side: string; posSide: string; orderId: string
    sz: string; fillSz: string; avgPx: string; state: string
    cTime: number; pnl: string; fillFee: string; fillFeeCcy: string
    px: string; category: string; lever: string; exchange: string
  }> }
  onSyncing?.(false) // 降级成功，清除"同步中"提示
  return liveData.orders.map(mapOrder)
}

/** 撤单原因映射：仅撤单类状态展示原因，其余返回占位符。 */
function cancelReasonLabel(state: string): string {
  if (state === 'mmp_canceled') return 'MMP 撤单'
  if (state === 'canceled') return '用户撤单'
  return '—'
}

const TradingHistoryPage = () => {
  const [syncing, setSyncing] = useState(false)
  const { pref, setPref } = useTimePref()
  const { engine, rows } = useGridEngine<TradeRecord>(schema, {
    dataFetcher: () => fetchOrdersHistory(setSyncing),
  })

  const handleTimePrefChange = useCallback((next: 'utc' | 'local') => {
    setPref(next)
    void engine.reload()
  }, [engine, setPref])

  const [search, setSearch] = useState('')
  const [sideFilter, setSideFilter] = useState<'all' | '多' | '空'>('all')
  const [page, setPage] = useState(1)

  // 页面级搜索/筛选（在 engine rows 之上叠加）
  const filtered = useMemo(() => {
    let result = rows
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter(t => t.symbol.toLowerCase().includes(q) || t.name.includes(q))
    }
    if (sideFilter !== 'all') {
      result = result.filter(t => (t.side as string).includes(sideFilter))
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

  const handleSideFilter = useCallback((side: 'all' | '多' | '空') => {
    setSideFilter(side)
    setPage(1)
  }, [])

  return (
    <div className="app">
      <header className="app-header">
        <h1>历史交易记录</h1>
        {syncing && <span className="text-xs text-[var(--brand)] ml-3">同步中…（首次加载，正在补齐本地归档）</span>}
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

          {/* 右侧：时间基准切换 + 方向筛选 */}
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

            {/* 方向筛选 */}
            <div className="flex gap-2">
              {(['all', '多', '空'] as const).map(s => (
                <button
                  key={s}
                  onClick={() => handleSideFilter(s)}
                  className={`px-3 py-1.5 text-xs rounded border cursor-pointer transition-all ${
                    sideFilter === s
                      ? 'border-[oklch(0.55_0.20_280_/0.3)] bg-[oklch(0.55_0.20_280_/0.12)] text-[var(--brand)]'
                      : 'border-[var(--border)] bg-transparent text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--muted-foreground)]'
                  }`}
                >
                  {s === 'all' ? '全部' : s === '多' ? '做多' : '做空'}
                </button>
              ))}
            </div>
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
        <div className="flex items-center justify-between p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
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
