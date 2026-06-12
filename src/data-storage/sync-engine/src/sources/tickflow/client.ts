import type {
  CompactKlineData,
  ExchangeInfo,
  Instrument,
  KlinesBatchResult,
  KlinesQuery,
  TickFlowClientConfig,
} from './types'
import { withRetry, type RetryConfig } from '../../http/retry'
import { TokenBucket } from '../../http/rate-limit'
import { HttpError } from '../../http/http-error'

/**
 * TickFlow API 客户端。
 *
 * 集成了重试（withRetry）、客户端限速（TokenBucket）和 HttpError 错误类型。
 *
 * @see {@link https://tickflow.org/docs | TickFlow API 文档}
 */
export class TickFlowClient {
  private baseUrl: string
  private apiKey?: string
  private retryConfig: RetryConfig
  private bucket?: TokenBucket

  /**
   * 创建 TickFlow 客户端实例。
   *
   * @param config - 客户端配置（含可选的弹性参数）
   */
  constructor(config: TickFlowClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://api.tickflow.org'
    this.apiKey = config.apiKey
    this.retryConfig = {
      maxRetries: config.maxRetries ?? 3,
      baseDelayMs: config.baseDelayMs,
      maxDelayMs: config.maxDelayMs,
    }
    if (config.rateLimitPerMin) {
      this.bucket = new TokenBucket({ perMinute: config.rateLimitPerMin })
    }
  }

  /**
   * 发送 GET 请求（带重试和限速保护）。
   *
   * @param path - API 路径
   * @param params - 查询参数
   * @returns 响应数据
   * @throws {HttpError} HTTP 错误
   */
  private async request<T>(
    path: string,
    params?: Record<string, string | number | undefined>,
  ): Promise<T> {
    return withRetry(async () => {
      // 限速：消费令牌（重试也会再次消费）
      if (this.bucket) await this.bucket.consume()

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

      // 收集响应头
      const resHeaders: Record<string, string> = {}
      res.headers.forEach((v, k) => { resHeaders[k.toLowerCase()] = v })

      if (!res.ok) {
        let body: string | undefined
        try { body = await res.text() } catch { /* ignore */ }
        throw new HttpError(
          `TickFlow API error: ${res.status} ${res.statusText}`,
          res.status,
          resHeaders,
          body,
        )
      }

      return res.json() as Promise<T>
    }, this.retryConfig)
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
   * 批量查询多个标的的历史 K 线。
   *
   * @param symbols - 证券代码列表（带交易所后缀）
   * @param period - K 线周期
   * @param options - 可选查询参数
   * @returns 每个标的的紧凑格式 K 线数据
   */
  async getKlinesBatch(
    symbols: string[],
    period: string,
    options?: { count?: number; startTime?: number; endTime?: number; adjust?: string },
  ): Promise<KlinesBatchResult> {
    const res = await this.request<{ data: KlinesBatchResult }>('/v1/klines/batch', {
      symbols: symbols.join(','),
      period,
      count: options?.count,
      start_time: options?.startTime,
      end_time: options?.endTime,
      adjust: options?.adjust,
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
