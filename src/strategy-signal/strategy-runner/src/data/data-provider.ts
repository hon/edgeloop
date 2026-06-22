import type { PgDataStore } from '@hon/edgeloop/market-data'
import type { Candle, Interval } from '@hon/edgeloop-types'
import type { CandleEvent } from '../core/types'
import type { EventBus } from '../core/event-bus'

/**
 * 数据提供者接口。
 *
 * 负责从数据存储层轮询最新 K 线和按需拉取历史数据。
 * 目前唯一实现为 createDataProvider（基于 PgDataStore）。
 */
export interface DataProvider {
  /** 启动轮询：按固定间隔从存储拉取数据并分发 candle 事件到事件总线 */
  startPolling(symbols: string[], interval: string, bus: EventBus): void
  /** 停止轮询，清除定时器 */
  stopPolling(): void
  /** 按时间范围拉取历史 K 线 */
  fetchHistory(symbol: string, interval: string, from: number, to: number): Promise<Candle[]>
}

/**
 * 创建基于 PgDataStore 的数据提供者实例。
 *
 * 每 5 秒轮询一次最新数据，将 candle 事件分发至事件总线。
 *
 * @param store - PgDataStore 实例，用于查询 K 线数据
 * @param historyDepth - 每次事件附带的历史 K 线条数（默认 50）
 * @returns DataProvider 实例
 */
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
