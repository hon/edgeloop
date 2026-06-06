import type { GetCandlesParams, OkxClientConfig } from './types'

/**
 * OKX API 客户端。
 *
 * 封装 OKX REST API 的认证签名与 HTTP 请求，
 * 支持自定义 fetch 以实现代理等网络配置。
 *
 * @see {@link https://www.okx.com/docs-v5/en/#rest-api | OKX REST API 文档}
 */
export class OkxClient {
  private baseUrl: string
  private apiKey: string
  private secretKey: string
  private passphrase: string
  private fetchFn: typeof fetch

  /**
   * 创建 OKX 客户端实例。
   *
   * @param config - 客户端配置
   */
  constructor(config: OkxClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://www.okx.com'
    this.apiKey = config.apiKey
    this.secretKey = config.secretKey
    this.passphrase = config.passphrase
    this.fetchFn = config.fetchFn ?? globalThis.fetch
  }

  /**
   * 生成 OKX API 请求的 HMAC-SHA256 签名。
   *
   * @param timestamp - ISO 8601 时间戳
   * @param method - HTTP 方法（GET / POST）
   * @param requestPath - 请求路径（含查询参数）
   * @param body - 请求体字符串
   * @returns Base64 编码的签名
   */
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

  /**
   * 发送带认证的 HTTP 请求。
   *
   * @param method - HTTP 方法
   * @param path - API 路径
   * @param queryParams - 查询参数
   * @returns 解析后的 API 响应数据
   * @throws HTTP 错误或 API 业务错误
   */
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
      if (qs) requestPath += `?${qs}`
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

  /**
   * 获取 K 线数据。
   *
   * @param params - 查询参数
   * @returns 原始 K 线字符串数组
   */
  async getCandles(params: GetCandlesParams): Promise<string[][]> {
    return this.request<string[][]>('GET', '/api/v5/market/candles', {
      instId: params.instId,
      bar: params.bar,
      after: params.after,
      before: params.before,
      limit: params.limit,
    })
  }

  /**
   * 获取可交易合约列表。
   *
   * @returns 合约信息列表（含 instId、基础币种、计价币种、合约类型）
   */
  async getInstruments(): Promise<
    Array<{ instId: string; baseCcy: string; quoteCcy: string; instType: string }>
  > {
    return this.request('GET', '/api/v5/public/instruments', {
      instType: 'SWAP',
    })
  }
}
