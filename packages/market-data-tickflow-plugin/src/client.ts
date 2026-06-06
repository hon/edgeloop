import type {
  CompactKlineData,
  ExchangeInfo,
  Instrument,
  KlinesQuery,
  TickFlowClientConfig,
} from './types'

/**
 * TickFlow API 客户端。
 *
 * TickFlow 提供全球金融市场（股票、加密货币等）的
 * 历史 K 线数据、交易品种查询等 REST API。
 *
 * @see {@link https://tickflow.org/docs | TickFlow API 文档}
 */
export class TickFlowClient {
  private baseUrl: string
  private apiKey?: string

  /**
   * 创建 TickFlow 客户端实例。
   *
   * @param config - 客户端配置
   */
  constructor(config: TickFlowClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://api.tickflow.org'
    this.apiKey = config.apiKey
  }

  /**
   * 发送 GET 请求。
   *
   * @param path - API 路径
   * @param params - 查询参数
   * @returns 响应数据
   */
  private async request<T>(
    path: string,
    params?: Record<string, string | number | undefined>,
  ): Promise<T> {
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
        const body = (await res.json()) as { msg?: string }
        if (body.msg) detail = body.msg
      } catch {}
      throw new Error(`TickFlow API error: ${detail}`)
    }
    return res.json() as Promise<T>
  }

  /**
   * 查询历史 K 线数据。
   *
   * @param query - K 线查询参数
   * @returns 紧凑格式 K 线数据
   */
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

  /**
   * 查询多个交易品种的信息。
   *
   * @param symbols - 品种符号列表
   * @returns 品种信息列表
   */
  async getInstruments(symbols: string[]): Promise<Instrument[]> {
    const res = await this.request<{ data: Instrument[] }>('/v1/instruments', {
      symbols: symbols.join(','),
    })
    return res.data
  }

  /** 获取支持的交易所列表 */
  async getExchanges(): Promise<ExchangeInfo[]> {
    const res = await this.request<{ data: ExchangeInfo[] }>('/v1/exchanges')
    return res.data
  }

  /**
   * 查询指定交易所的交易品种。
   *
   * @param exchange - 交易所标识
   * @param type - 品种类型过滤（可选）
   * @returns 品种信息列表
   */
  async getExchangeInstruments(exchange: string, type?: string): Promise<Instrument[]> {
    const path = `/v1/exchanges/${exchange}/instruments`
    const params = type ? { type } : undefined
    const res = await this.request<{ data: Instrument[] }>(path, params)
    return res.data
  }
}
