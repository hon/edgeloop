import type { DashboardStats } from './types'

/** 统计看板全量 mock 数据 */
export const mockDashboardStats: DashboardStats = {
  profile: {
    name: '林嘉伟',
    id: 'TRD-00428',
    strategy: '动量突破',
    joinDate: '2023-03-15',
    totalPnL: 284520,
    monthlyReturn: 12.8,
    maxDrawdown: -4.2,
    sharpeRatio: 1.87,
  },
  metrics: [
    { label: '今日盈亏',    value: '+¥18,340',  change: { text: '+2.4% vs 昨日', direction: 'up' },   variant: 'green' },
    { label: '成交笔数',    value: 47,          change: { text: '+8 vs 昨日',     direction: 'up' },   variant: 'blue' },
    { label: '胜率',        value: '68.2%',     change: { text: '+3.1% vs 上周',  direction: 'up' },   variant: 'green' },
    { label: '平均持仓',    value: '2.4h',      change: { text: '-12min vs 上周', direction: 'down' }, variant: 'amber' },
    { label: '盈亏比',      value: 2.15,        change: { text: '+0.3 vs 上月',   direction: 'up' },   variant: 'purple' },
    { label: '今日亏损笔',  value: 15,          change: { text: '-2 vs 昨日',     direction: 'down' }, variant: 'red' },
  ],
  pnlCharts: [
    {
      period: '7d',
      labels: ['06-03', '06-04', '06-05', '06-06', '06-07', '06-08', '06-09'],
      values: [12400, -3200, 28700, 15600, -8400, 22100, 18340],
      cumulative: [12400, 9200, 37900, 53500, 45100, 67200, 85540],
    },
    {
      period: '30d',
      labels: Array.from({ length: 30 }, (_, i) => {
        const d = new Date(2026, 4, 11 + i)
        return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      }),
      values: [
        8200, -5400, 15600, 12300, -2100, 28400, 18900, -7600, 32100, 45200,
        -12300, 9800, 16700, -4500, 23400, 31200, -8900, 14500, 27800, 19200,
        -3400, 35600, 22100, -6700, 18400, 29500, 11200, -2300, 26800, 18340,
      ],
      cumulative: [
        8200, 2800, 18400, 30700, 28600, 57000, 75900, 68300, 100400, 145600,
        133300, 143100, 159800, 155300, 178700, 209900, 201000, 215500, 243300, 262500,
        259100, 294700, 316800, 310100, 328500, 358000, 369200, 366900, 393700, 412040,
      ],
    },
    {
      period: '90d',
      labels: Array.from({ length: 90 }, (_, i) => {
        const d = new Date(2026, 2, 12 + i)
        return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      }),
      values: Array.from({ length: 90 }, () => Math.round((Math.random() - 0.4) * 30000)),
      cumulative: [],
    },
    {
      period: '1y',
      labels: Array.from({ length: 252 }, (_, i) => {
        const d = new Date(2025, 5, 2 + i)
        return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      }),
      values: Array.from({ length: 252 }, () => Math.round((Math.random() - 0.38) * 35000)),
      cumulative: [],
    },
  ],
  distribution: [
    { label: '贵州茅台', value: 28, color: '#00e09e' },
    { label: '宁德时代', value: 22, color: '#3b82f6' },
    { label: '比亚迪',   value: 18, color: '#a78bfa' },
    { label: '中芯国际', value: 14, color: '#f59e0b' },
    { label: '海光信息', value: 10, color: '#ec4899' },
    { label: '其他',     value: 8,  color: '#4a5a74' },
  ],
  topHoldings: [
    { symbol: '宁德时代', pnl: 12500 },
    { symbol: '海光信息', pnl: 8200 },
    { symbol: '比亚迪',   pnl: 5400 },
    { symbol: '贵州茅台', pnl: 3500 },
    { symbol: '中芯国际', pnl: -2800 },
  ],
}

/**
 * 计算指定周期的累计值（用于随机生成的 90d/1y 数据）。
 *
 * 将每日盈亏数组转换为累计盈亏数组，每个元素为到该日为止的盈亏总和。
 *
 * @param values - 每日盈亏值数组
 * @returns 累计盈亏值数组
 */
export function computeCumulative(values: number[]): number[] {
  return values.reduce<number[]>((acc, v) => {
    acc.push((acc[acc.length - 1] ?? 0) + v)
    return acc
  }, [])
}

// 补齐 90d 和 1y 的累计值
mockDashboardStats.pnlCharts = mockDashboardStats.pnlCharts.map(chart => ({
  ...chart,
  cumulative: chart.cumulative.length > 0 ? chart.cumulative : computeCumulative(chart.values),
}))
