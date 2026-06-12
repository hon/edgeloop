/** OKX API 客户端配置 */
export interface OkxClientConfig {
  /** API Key */
  apiKey: string
  /** Secret Key */
  secretKey: string
  /** API Passphrase */
  passphrase: string
  /** API 基础 URL，默认 `https://www.okx.com` */
  baseUrl?: string
  /** 自定义 fetch 函数，用于支持代理等场景。默认使用全局 fetch */
  fetchFn?: typeof fetch
  /**
   * HTTP 代理 URL，如 `http://127.0.0.1:50889`。
   * 默认从 `https_proxy` 或 `http_proxy` 环境变量自动读取。
   * 设置为空字符串可强制不使用代理。
   */
  proxyUrl?: string
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries?: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
  /** 每分钟最大请求数。不配置则不限制 */
  rateLimitPerMin?: number
}

/** OKX K 线查询参数 */
export interface GetCandlesParams {
  /** 产品 ID，如 `'BTC-USDT'` */
  instId: string
  /** K 线周期，如 `'1m'`, `'1H'`, `'1D'` */
  bar?: string
  /** 筛选时间之前的 K 线（Unix 毫秒） */
  after?: number
  /** 筛选时间之后的 K 线（Unix 毫秒） */
  before?: number
  /** 返回数量限制，默认 100，最大 300 */
  limit?: number
}

/**
 * OKX K 线原始行数据（字符串元组）。
 *
 * OKX API 返回的 K 线每行是一个字符串数组，各索引含义：
 * - [0] 开盘时间
 * - [1] 开盘价
 * - [2] 最高价
 * - [3] 最低价
 * - [4] 收盘价
 * - [5] 成交量
 * - [6] 币种成交量
 * - [7] 币种报价成交量
 * - [8] 是否确认
 */
export type OkxCandleRow = [
  ts: string,
  open: string,
  high: string,
  low: string,
  close: string,
  volume: string,
  volCcy: string,
  volCcyQuote: string,
  confirm: string,
]
