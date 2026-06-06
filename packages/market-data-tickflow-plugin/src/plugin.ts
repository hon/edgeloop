import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { HistoricalQuery, MarketDataEvent, SymbolDescriptor } from '@hon/trading-agents-types'
import type { Observable } from 'rxjs'
import { TickFlowClient } from './client'
import { compactKlineToCandles, instrumentToSymbol, toTickflowSymbol } from './mappers'
import type { TickFlowClientConfig } from './types'

/**
 * TickFlow 市场数据源插件。
 *
 * 实现 `DataSourcePlugin` 接口，通过 TickFlow API 提供
 * A 股市场（上海/深圳）的历史 K 线数据查询。
 *
 * @example
 * ```ts
 * const plugin = new TickFlowPlugin({ apiKey: '...' })
 * await plugin.connect({})
 * const candles = await plugin.fetchHistorical({
 *   type: 'candle',
 *   symbol: 'SH:600519',
 *   interval: interval('1d'),
 *   from: 1700000000000,
 *   to: 1700086400000,
 * })
 * ```
 */
export class TickFlowPlugin implements DataSourcePlugin {
  id = 'tickflow'
  private client: TickFlowClient | undefined
  private config: TickFlowClientConfig

  constructor(config: TickFlowClientConfig) {
    this.config = config
  }

  async connect(config: Record<string, unknown>): Promise<void> {
    this.client = new TickFlowClient({
      apiKey: (config.apiKey as string) ?? this.config.apiKey,
      baseUrl: (config.baseUrl as string) ?? this.config.baseUrl,
    })
  }

  async disconnect(): Promise<void> {
    this.client = undefined
  }

  async availableSymbols(): Promise<SymbolDescriptor[]> {
    if (!this.client) throw new Error('Plugin not connected')
    const [sh, sz] = await Promise.all([
      this.client.getExchangeInstruments('SH', 'stock'),
      this.client.getExchangeInstruments('SZ', 'stock'),
    ])
    return [...sh, ...sz].map(instrumentToSymbol)
  }

  async fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]> {
    if (!this.client) throw new Error('Plugin not connected')

    if (query.type !== 'candle') {
      throw new Error('不支持的数据类型')
    }

    const data = await this.client.getKlines({
      symbol: toTickflowSymbol(query.symbol),
      period: query.interval,
      from: query.from,
      to: query.to,
    })

    const candles = compactKlineToCandles(data, query.interval)
    const now = Date.now()

    return candles.map((candle, i) => ({
      type: 'candle' as const,
      meta: {
        source: 'tickflow',
        symbol: query.symbol,
        timestamp: data.timestamp[i],
        receivedAt: now,
      },
      payload: candle,
    }))
  }

  subscribe(_symbol: string): Observable<MarketDataEvent> {
    throw new Error('需配置 apiKey 开启完整服务')
  }

  unsubscribe(_symbol: string): void {}
}
