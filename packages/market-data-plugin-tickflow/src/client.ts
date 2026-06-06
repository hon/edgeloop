import type { TickFlowClientConfig, KlinesQuery } from './types'
import type { CompactKlineData, Instrument, ExchangeInfo } from './types'

export class TickFlowClient {
  private baseUrl: string
  private apiKey?: string

  constructor(config: TickFlowClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://api.tickflow.org'
    this.apiKey = config.apiKey
  }

  private async request<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
    const url = new URL(path, this.baseUrl)
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) {
          url.searchParams.set(key, String(value))
        }
      }
    }
    const headers: Record<string, string> = {}
    if (this.apiKey) {
      headers['x-api-key'] = this.apiKey
    }
    const res = await fetch(url.toString(), { headers })
    if (!res.ok) {
      let detail = `${res.status} ${res.statusText}`
      try {
        const body = await res.json() as { msg?: string }
        if (body.msg) detail = body.msg
      } catch {}
      throw new Error(`TickFlow API error: ${detail}`)
    }
    return res.json() as Promise<T>
  }

  async getKlines(query: KlinesQuery): Promise<CompactKlineData> {
    const res = await this.request<{ data: CompactKlineData }>('/v1/klines', {
      symbol: query.symbol,
      period: query.period,
      count: query.count,
      from: query.from,
      to: query.to,
    })
    return res.data
  }

  async getInstruments(symbols: string[]): Promise<Instrument[]> {
    const res = await this.request<{ data: Instrument[] }>('/v1/instruments', {
      symbols: symbols.join(','),
    })
    return res.data
  }

  async getExchanges(): Promise<ExchangeInfo[]> {
    const res = await this.request<{ data: ExchangeInfo[] }>('/v1/exchanges')
    return res.data
  }

  async getExchangeInstruments(exchange: string, type?: string): Promise<Instrument[]> {
    const path = `/v1/exchanges/${exchange}/instruments`
    const params = type ? { type } : undefined
    const res = await this.request<{ data: Instrument[] }>(path, params)
    return res.data
  }
}
