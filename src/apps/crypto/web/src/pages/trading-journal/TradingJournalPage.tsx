import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { mockDashboardStats } from '../../data/stats'
import type { DashboardStats } from '../../data/types'
import { fetchRoundTrips, type RoundTrip } from '../summary/summary-api'
import TraderProfile from './TraderProfile'
import MetricCard from './MetricCard'
import PnLChart from './PnLChart'
import DistributionChart from './DistributionChart'
import TopHoldings from './TopHoldings'

/**
 * 从真实 RoundTrip 列表派生看板统计（替换 mock）。
 *
 * profile 为静态平台信息，沿用 mock；其余指标从 round-trips 实时计算。
 *
 * @param rts - 真实 RoundTrip 列表
 * @returns 看板统计
 */
function deriveStats(rts: RoundTrip[]): DashboardStats {
  const pnls = rts.map((r) => Number(r.net_pnl) || 0)
  const totalPnL = pnls.reduce((a, b) => a + b, 0)
  const wins = pnls.filter((p) => p > 0).length

  const distMap = new Map<string, number>()
  for (const r of rts) {
    const key = r.symbol || r.instrument_name || r.instrument_id
    distMap.set(key, (distMap.get(key) ?? 0) + (Number(r.net_pnl) || 0))
  }
  const distribution = (Array.from(distMap.entries()) as [string, number][])
    .map(([label, value]) => ({ label, value, color: value >= 0 ? 'var(--brand)' : 'oklch(0.55_0.23_25)' }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))

  const topHoldings = distribution.slice(0, 3).map((d) => ({ symbol: d.label, pnl: d.value }))

  const byDay = new Map<string, number>()
  for (const r of rts) {
    const day = (r.exit_time || '').slice(0, 10)
    if (!day) continue
    byDay.set(day, (byDay.get(day) ?? 0) + (Number(r.net_pnl) || 0))
  }
  const labels = Array.from(byDay.keys()).sort()
  let cum = 0
  const cumulative = labels.map((d) => (cum += byDay.get(d) ?? 0))
  const values = labels.map((d) => byDay.get(d) ?? 0)

  return {
    profile: mockDashboardStats.profile,
    metrics: [
      { label: '累计盈亏', value: `${totalPnL >= 0 ? '+' : ''}${totalPnL.toFixed(0)}`, change: { text: `${rts.length} 笔`, direction: totalPnL >= 0 ? 'up' : 'down' }, variant: totalPnL >= 0 ? 'green' : 'red' },
      { label: '交易笔数', value: rts.length, change: { text: 'closed', direction: 'up' }, variant: 'blue' },
      { label: '盈利笔数', value: wins, change: { text: `${rts.length ? Math.round((wins / rts.length) * 100) : 0}% 胜率`, direction: 'up' }, variant: 'green' },
      { label: '亏损笔数', value: rts.length - wins, change: { text: 'closed', direction: 'down' }, variant: 'red' },
    ],
    pnlCharts: [{ period: '1y', labels, values, cumulative }],
    distribution,
    topHoldings,
  }
}

const TradingJournalPage = () => {
  const [stats, setStats] = useState<DashboardStats>(mockDashboardStats)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchRoundTrips()
      .then((rts) => setStats(rts.length ? deriveStats(rts) : mockDashboardStats))
      .catch(() => setStats(mockDashboardStats))
      .finally(() => setLoading(false))
  }, [])

  const { profile, metrics, pnlCharts, distribution, topHoldings } = stats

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
        <h1>交易记录</h1>
        <p className="app-subtitle">交易统计看板 · 记录与复盘</p>
      </header>

      <main className="app-main">
        {/* 交易员信息栏 */}
        <TraderProfile profile={profile} />

        {/* 6 个指标卡 */}
        <div className="grid grid-cols-6 gap-4 max-lg:grid-cols-3 max-sm:grid-cols-2">
          {metrics.map((m) => (
            <MetricCard key={m.label} {...m} />
          ))}
        </div>

        {/* 图表 + 侧栏 */}
        <div className="grid grid-cols-[1fr_380px] gap-5 max-lg:grid-cols-1">
          {/* 盈亏走势图 */}
          <PnLChart charts={pnlCharts} />

          {/* 侧栏面板 */}
          <div className="flex flex-col gap-5">
            <DistributionChart distribution={distribution} />
            <TopHoldings holdings={topHoldings} />
          </div>
        </div>

        {/* 导航到底部页面 */}
        <div className="flex gap-4 pt-2">
          <Link to="/trading-journal/ledger" className="flex-1 p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] no-underline text-[var(--foreground)] hover:border-[var(--brand)] transition-all">
            <div className="font-semibold text-base mb-1">交易台账</div>
            <div className="text-xs text-[var(--muted)]">查看当月明细 · 添加交易记录</div>
          </Link>
          <Link to="/trading-journal/list" className="flex-1 p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] no-underline text-[var(--foreground)] hover:border-[var(--brand)] transition-all">
            <div className="font-semibold text-base mb-1">历史交易</div>
            <div className="text-xs text-[var(--muted)]">搜索筛选 · 历史记录回顾</div>
          </Link>
        </div>
      </main>
    </div>
  )
}

export default TradingJournalPage
