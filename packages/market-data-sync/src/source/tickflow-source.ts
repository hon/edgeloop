import type { SyncSource, ARawRow } from './base'
import { TickFlowPlugin } from '@hon/trading-agents/market-data-tickflow-plugin'
import { interval } from '@hon/trading-agents-types'

/**
 * TickFlow（A 股）同步适配器。
 *
 * 包装 TickFlowPlugin 的 fetchHistorical 方法。
 * 注意：返回数据不含 instrument_id/interval/date_closed，由 SyncManager 补充。
 */
export class TickFlowSource implements SyncSource {
  readonly exchange = 'TICKFLOW'
  readonly kind = 'a-stock' as const
  private plugin: TickFlowPlugin
  private config: Record<string, unknown>

  constructor(config: Record<string, unknown>) {
    this.plugin = new TickFlowPlugin(config as any)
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
  ): Promise<ARawRow[]> {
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
        dateClosed: new Date(evt.meta.timestamp).toISOString().slice(0, 10),
        open: p.open,
        high: p.high,
        low: p.low,
        close: p.close,
        volume: p.volume,
        amount: p.amount ?? 0,
        adjustFlag: 'none',
        changeRatio: p.changeRatio ?? null,
        turnoverRate: p.turnoverRate ?? null,
        tradeDays: p.tradeDays ?? null,
      } satisfies ARawRow
    })
  }
}
