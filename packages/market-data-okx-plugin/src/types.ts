export interface OkxClientConfig {
  apiKey: string
  secretKey: string
  passphrase: string
  baseUrl?: string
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
