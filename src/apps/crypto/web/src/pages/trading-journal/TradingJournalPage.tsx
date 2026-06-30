import { Link } from 'react-router-dom'
import { mockDashboardStats } from '../../data/stats'
import TraderProfile from './TraderProfile'
import MetricCard from './MetricCard'
import PnLChart from './PnLChart'
import DistributionChart from './DistributionChart'
import TopHoldings from './TopHoldings'

const TradingJournalPage = () => {
  const { profile, metrics, pnlCharts, distribution, topHoldings } = mockDashboardStats

  return (
    <div className="app">
      <header className="app-header">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-sm text-[var(--muted)] hover:text-[var(--brand)] no-underline">← 返回</Link>
          <div>
            <h1>交易日志</h1>
            <p className="app-subtitle">交易统计看板 · 记录与复盘</p>
          </div>
        </div>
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
