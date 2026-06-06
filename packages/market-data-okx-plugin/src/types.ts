export interface OkxClientConfig {
  apiKey: string
  secretKey: string
  passphrase: string
  baseUrl?: string
  /** 自定义 fetch 函数，用于支持代理等场景。默认使用全局 fetch */
  fetchFn?: typeof fetch
}

export interface GetCandlesParams {
  instId: string
  bar?: string
  after?: number
  before?: number
  limit?: number
}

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
