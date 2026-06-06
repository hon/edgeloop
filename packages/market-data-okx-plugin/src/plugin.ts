import { Observable, throwError } from 'rxjs'
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { MarketDataEvent, HistoricalQuery, SymbolDescriptor } from '@hon/trading-agents-types'
import { OkxClient } from './client'
import type { OkxClientConfig } from './types'
import { parseSymbol, intervalToOkxBar, okxCandlesToCandles } from './mappers'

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
    })
  }

  async disconnect(): Promise<void> {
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

  unsubscribe(_symbol: string): void {
  }
}
