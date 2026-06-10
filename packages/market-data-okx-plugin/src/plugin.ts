import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { HistoricalQuery, MarketDataEvent, SymbolDescriptor } from '@hon/trading-agents-types'
import { type Observable, throwError } from 'rxjs'
import { OkxClient } from './client'
import { intervalToOkxBar, okxCandlesToCandles, parseSymbol } from './mappers'
import type { OkxClientConfig } from './types'

/**
 * OKX 市场数据源插件。
 *
 * 实现 `DataSourcePlugin` 接口，提供 OKX 交易所的 K 线历史数据查询。
 * 实时订阅（WebSocket）当前暂不支持。
 *
 * @example
 * ```ts
 * const plugin = new OkxPlugin({
 *   apiKey: '...',
 *   secretKey: '...',
 *   passphrase: '...',
 * })
 * await plugin.connect({})
 * const candles = await plugin.fetchHistorical({
 *   type: 'candle',
 *   symbol: 'OKX:BTC-USDT',
 *   interval: interval('1h'),
 *   from: 1700000000000,
 *   to: 1700086400000,
 * })
 * ```
 */
export class OkxPlugin implements DataSourcePlugin {
  id = 'okx'
  private client: OkxClient | undefined
  private config: OkxClientConfig

  constructor(config: OkxClientConfig) {
    this.config = config
  }

  async connect(_config: Record<string, unknown>): Promise<void> {
    this.client = new OkxClient({
      apiKey: (_config.apiKey as string) ?? this.config.apiKey,
      secretKey: (_config.secretKey as string) ?? this.config.secretKey,
      passphrase: (_config.passphrase as string) ?? this.config.passphrase,
      baseUrl: (_config.baseUrl as string) ?? this.config.baseUrl,
      fetchFn: this.config.fetchFn,
      proxyUrl: this.config.proxyUrl,
    })
  }

  async disconnect(): Promise<void> {
    this.client?.close()
    this.client = undefined
  }

  async availableSymbols(): Promise<SymbolDescriptor[]> {
    if (!this.client) throw new Error('Plugin not connected')
    const instruments = await this.client.getInstruments()
    return instruments.map((inst: { instId: string }) => ({
      exchange: 'OKX',
      base: inst.instId,
    }))
  }

  async fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]> {
    if (!this.client) throw new Error('Plugin not connected')

    if (query.type !== 'candle') {
      throw new Error('不支持的数据类型')
    }

    const instId = parseSymbol(query.symbol)
    const rawRows = await this.client.getCandles({
      instId,
      bar: intervalToOkxBar(query.interval),
      after: query.to,
      before: query.from,
      limit: 300,
    })

    const candles = okxCandlesToCandles(rawRows, query.interval)
    const now = Date.now()

    return candles.map((candle, i) => ({
      type: 'candle' as const,
      meta: {
        source: 'okx',
        symbol: query.symbol,
        timestamp: Number.parseInt(rawRows[i][0], 10),
        receivedAt: now,
      },
      payload: candle,
    }))
  }

  subscribe(_symbol: string): Observable<MarketDataEvent> {
    return throwError(() => new Error('暂不支持实时订阅'))
  }

  unsubscribe(_symbol: string): void {}
}
