/**
 * TickFlow 紧凑格式 K 线数据。
 *
 * 为减少传输体积，数据以列式（columnar）结构存储——
 * 每个字段是等长数组，按索引对应单根 K 线。
 */
export interface CompactKlineData {
  /** 时间戳数组（Unix 毫秒） */
  timestamp: number[]
  /** 开盘价数组 */
  open: number[]
  /** 最高价数组 */
  high: number[]
  /** 最低价数组 */
  low: number[]
  /** 收盘价数组 */
  close: number[]
  /** 成交量数组 */
  volume: number[]
  /** 成交额数组 */
  amount: number[]
}

/** TickFlow 交易品种信息 */
export interface Instrument {
  /** 品种代码，如 `'AAPL'`, `'BTC-USDT'` */
  symbol: string
  /** 品种名称 */
  name: string
  /** 交易所标识 */
  exchange: string
  /** 内部编码 */
  code: string
  /** 地区 */
  region: string
  /** 品种类型，如 `'stock'`, `'crypto'` */
  type: string
  /** 扩展信息 */
  ext?: Record<string, unknown>
}

/** 交易所概览信息 */
export interface ExchangeInfo {
  /** 交易所标识 */
  exchange: string
  /** 所在地区 */
  region: string
  /** 可交易品种数量 */
  count: number
}

/** TickFlow K 线查询参数 */
export interface KlinesQuery {
  /** 交易对符号 */
  symbol: string
  /** K 线周期，如 `'1m'`, `'1h'`, `'1d'` */
  period?: string
  /** 返回 K 线数量 */
  count?: number
  /** 起始时间（Unix 毫秒） */
  from?: number
  /** 结束时间（Unix 毫秒） */
  to?: number
}

/**
 * 标的过滤规则。
 *
 * 所有条件同时生效（AND）。不配置任何条件则不过滤。
 *
 * @example
 * ```ts
 * // 仅保留 3/6/0 开头的 A 股，排除 ST 和新股
 * { codePrefixes: ['3','6','0'], excludeNamePatterns: ['ST'], minListedDays: 180 }
 * ```
 */
export interface SymbolFilter {
  /** 仅保留代码以这些前缀开头的标的（如 ['3','6','0']） */
  codePrefixes?: string[]
  /** 排除名称中包含这些模式的标的（如 ['ST']） */
  excludeNamePatterns?: string[]
  /** 排除上市不足 N 天的标的。需要 Instrument.ext.listing_date 字段 */
  minListedDays?: number
}

/** TickFlow API 客户端配置 */
export interface TickFlowClientConfig {
  /** API Key（可选，用于高频率调用） */
  apiKey?: string
  /** API 基础 URL，默认 `https://api.tickflow.org` */
  baseUrl?: string
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries?: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
  /** 每分钟最大请求数。不配置则不限制 */
  rateLimitPerMin?: number
  /** 标的过滤规则。不配置同步全部标的 */
  symbolFilter?: SymbolFilter
}

/** 批量 K 线查询结果（列式紧凑格式） */
export interface KlinesBatchResult {
  [symbol: string]: CompactKlineData
}
