/** 交易方向 */
export type TradeSide = 'buy' | 'sell'

/** 交易状态 */
export type TradeStatus = 'open' | 'closed' | 'partial'

/** 单笔交易记录 */
export interface TradeRecord {
  /** 交易时间（HH:mm:ss） */
  time: string
  /** 交易日期（YYYY-MM-DD） */
  date: string
  /** 品种代码 */
  symbol: string
  /** 品种名称 */
  name: string
  /** 方向 */
  side: TradeSide
  /** 成交价格 */
  price: number
  /** 数量 */
  qty: number
  /** 成交额 */
  amount: number
  /** 手续费 */
  fee: number
  /** 盈亏（已实现盈亏；0 表示未平仓） */
  pnl: number
  /** 持仓状态 */
  status: TradeStatus
  /** 允许索引访问（grid-engine TableView 需要 Record<string, unknown>） */
  [key: string]: unknown
}

/** 交易员信息 */
export interface TraderProfile {
  name: string
  id: string
  strategy: string
  joinDate: string
  totalPnL: number
  monthlyReturn: number
  maxDrawdown: number
  sharpeRatio: number
}

/** 指标卡颜色变体 */
export type MetricVariant = 'green' | 'red' | 'blue' | 'amber' | 'purple' | 'neutral'

/** 指标卡数据 */
export interface MetricCardData {
  label: string
  value: string | number
  change: { text: string; direction: 'up' | 'down' }
  variant: MetricVariant
}

/** 盈亏走势图周期 */
export type ChartPeriod = '7d' | '30d' | '90d' | '1y'

/** 盈亏走势图数据 */
export interface PnLChartData {
  period: ChartPeriod
  labels: string[]
  values: number[]
  cumulative: number[]
}

/** 品种分布条目 */
export interface DistributionEntry {
  label: string
  value: number
  color: string
}

/** 持仓盈亏排行条目 */
export interface TopHolding {
  symbol: string
  pnl: number
}

/** 统计看板全量数据 */
export interface DashboardStats {
  profile: TraderProfile
  metrics: MetricCardData[]
  pnlCharts: PnLChartData[]
  distribution: DistributionEntry[]
  topHoldings: TopHolding[]
}
