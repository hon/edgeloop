import type { PgDataStore } from '@hon/edgeloop/market-data'
import type { Candle, Interval } from '@hon/edgeloop-types'
import type { CandleEvent } from '../core/types'
import type { EventBus } from '../core/event-bus'

export interface DataProvider {
  startPolling(symbols: string[], interval: string, bus: EventBus): void
  stopPolling(): void
  fetchHistory(symbol: string, interval: string, from: number, to: number): Promise<Candle[]>
}

export function createDataProvider(store: PgDataStore, historyDepth: number = 50): DataProvider {
  let timer: ReturnType<typeof setInterval> | null = null

  return {
    startPolling(symbols, interval, bus) {
      timer = setInterval(async () => {
        for (const symbol of symbols) {
          try {
            const events = await store.query({
              symbol,
              interval: interval as Interval,
              from: Date.now() - 3600000,
              to: Date.now(),
            })
            const candles = events.map(e => e.payload as Candle)
            if (candles.length === 0) continue

            const latest = candles[candles.length - 1]
            const history = candles.slice(-historyDepth - 1, -1)

            const event: CandleEvent = {
              type: 'candle',
              symbol,
              interval,
              candle: latest,
              history,
            }

            bus.dispatch(event)
          } catch (err) {
            console.error(`[data-provider] Failed to poll ${symbol}:`, err)
          }
        }
      }, 5000)
    },

    stopPolling() {
      if (timer) { clearInterval(timer); timer = null }
    },

    async fetchHistory(symbol, interval, from, to) {
      const events = await store.query({
        symbol, interval: interval as Interval, from, to,
      })
      return events.map(e => e.payload as Candle)
    },
  }
}
