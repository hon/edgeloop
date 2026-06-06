import type { Interval } from '@hon/trading-agents-types'

export interface CompactKlineData {
  timestamp: number[]
  open: number[]
  high: number[]
  low: number[]
  close: number[]
  volume: number[]
  amount: number[]
}

export interface Instrument {
  symbol: string
  name: string
  exchange: string
  code: string
  region: string
  type: string
  ext?: Record<string, unknown>
}

export interface ExchangeInfo {
  exchange: string
  region: string
  count: number
}

export interface KlinesQuery {
  symbol: string
  period?: string
  count?: number
  from?: number
  to?: number
}

export interface TickFlowClientConfig {
  apiKey?: string
  baseUrl?: string
}
