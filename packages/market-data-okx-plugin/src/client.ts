import type { OkxClientConfig, GetCandlesParams } from './types'

export class OkxClient {
  private baseUrl: string
  private apiKey: string
  private secretKey: string
  private passphrase: string
  private fetchFn: typeof fetch

  constructor(config: OkxClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://www.okx.com'
    this.apiKey = config.apiKey
    this.secretKey = config.secretKey
    this.passphrase = config.passphrase
    this.fetchFn = config.fetchFn ?? globalThis.fetch
  }

  private async sign(
    timestamp: string,
    method: string,
    requestPath: string,
    body: string,
  ): Promise<string> {
    const encoder = new TextEncoder()
    const message = timestamp + method + requestPath + body
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(this.secretKey),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    )
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message))
    return btoa(String.fromCharCode(...new Uint8Array(signature)))
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    queryParams?: Record<string, string | number | undefined>,
  ): Promise<T> {
    let requestPath = path
    if (queryParams) {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(queryParams)) {
        if (value !== undefined) params.set(key, String(value))
      }
      const qs = params.toString()
      if (qs) requestPath += '?' + qs
    }

    const timestamp = new Date().toISOString()
    const url = `${this.baseUrl}${requestPath}`
    const sign = await this.sign(timestamp, method, requestPath, '')

    const headers: Record<string, string> = {
      'OK-ACCESS-KEY': this.apiKey,
      'OK-ACCESS-SIGN': sign,
      'OK-ACCESS-TIMESTAMP': timestamp,
      'OK-ACCESS-PASSPHRASE': this.passphrase,
      'Content-Type': 'application/json',
    }

    const res = await this.fetchFn(url, { method, headers })
    const body = (await res.json()) as { code: string; msg: string; data: T }

    if (!res.ok) {
      throw new Error(`OKX HTTP error: ${res.status} ${res.statusText}`)
    }

    if (body.code !== '0') {
      throw new Error(`OKX API error ${body.code}: ${body.msg}`)
    }

    return body.data
  }

  async getCandles(params: GetCandlesParams): Promise<string[][]> {
    return this.request<string[][]>('GET', '/api/v5/market/candles', {
      instId: params.instId,
      bar: params.bar,
      after: params.after,
      before: params.before,
      limit: params.limit,
    })
  }

  async getInstruments(): Promise<Array<{ instId: string; baseCcy: string; quoteCcy: string; instType: string }>> {
    return this.request('GET', '/api/v5/public/instruments', {
      instType: 'SWAP',
    })
  }
}
