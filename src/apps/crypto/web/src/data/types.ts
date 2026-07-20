/** 交易方向：long=做多，short=做空 */
export type TradeSide = 'long' | 'short'

/** 交易状态 */
export type TradeStatus = 'open' | 'closed' | 'partial'

/** 单笔交易记录 */
export interface TradeRecord {
  /** 开仓时间（HH:mm:ss） */
  time: string
  /** 开仓日期（YYYY-MM-DD） */
  date: string
  /** 平仓时间（可选，HH:mm:ss） */
  exitTime?: string
  /** 平仓日期（可选，YYYY-MM-DD） */
  exitDate?: string
  /** 品种代码 */
  symbol: string
  /** 品种名称 */
  name: string
  /** 方向：long=做多，short=做空；历史页为中文操作标签如"买入开多" */
  side: string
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
  /** 订单状态 */
  status: string
  /** 平台订单 ID（历史页使用） */
  orderId?: string
  /** 时间列时区后缀（如 `UTC+8`），由 formatExchangeTime 计算得出，renderer 拼接展示 */
  tzSuffix?: string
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
