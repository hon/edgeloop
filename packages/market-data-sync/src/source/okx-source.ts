import type { SyncSource, CryptoRawRow } from './base'
import { OkxPlugin } from '@hon/trading-agents/market-data-okx-plugin'
import { interval } from '@hon/trading-agents-types'

/**
 * OKX 同步适配器。
 *
 * 包装 OkxPlugin 的 fetchHistorical 方法，返回统一格式。
 * 注意：返回数据不含 exchange/symbol/interval，由 SyncManager 补充。
 */
export class OkxSource implements SyncSource {
  readonly exchange = 'OKX'
  readonly kind = 'crypto' as const
  private plugin: OkxPlugin
  private config: Record<string, unknown>

  constructor(config: Record<string, unknown>) {
    this.plugin = new OkxPlugin(config as any)
    this.config = config
  }

  async connect(_config: Record<string, unknown>): Promise<void> {
    await this.plugin.connect({ ...this.config, ..._config } as any)
  }

  async fetchSymbols(): Promise<string[]> {
    const descriptors = await this.plugin.availableSymbols()
    return descriptors.map(d => d.base)
  }

  async fetchKlines(
    symbol: string,
    intervalStr: string,
    from: number,
    to: number,
  ): Promise<CryptoRawRow[]> {
    const events = await this.plugin.fetchHistorical({
      type: 'candle',
      symbol: `${this.exchange}:${symbol}`,
      interval: interval(intervalStr),
      from,
      to,
    })

    return events.map(evt => {
      const p = evt.payload as any
      return {
        timestampStart: evt.meta.timestamp,
        open: p.open,
        high: p.high,
        low: p.low,
        close: p.close,
        volume: p.volume,
        quoteVolume: p.quoteVolume ?? 0,
        tradesCount: p.tradesCount ?? 0,
        takerBuyVolume: p.takerBuyVolume ?? 0,
        takerBuyQuote: p.takerBuyQuote ?? 0,
        openInterest: p.openInterest ?? 0,
        isComplete: p.isComplete ?? true,
      } satisfies CryptoRawRow
    })
  }
}
