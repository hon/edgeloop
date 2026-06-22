import type { StrategyEvent, EventSubscription } from './types'

export interface EventBus {
  subscribe(strategyId: string, subscriptions: EventSubscription[], symbols: string[]): void
  unsubscribe(strategyId: string): void
  dispatch(event: StrategyEvent): string[]
}

export function createEventBus(): EventBus {
  const subs = new Map<string, { subscriptions: EventSubscription[]; symbols: string[] }>()

  return {
    subscribe(id, subscriptions, symbols) {
      subs.set(id, { subscriptions, symbols })
    },
    unsubscribe(id) {
      subs.delete(id)
    },
    dispatch(event) {
      const targets: string[] = []
      for (const [id, { subscriptions, symbols }] of subs) {
        const sub = subscriptions.find(s => s.type === event.type)
        if (!sub) continue
        if (event.type === 'candle') {
          const ce = event as any
          if (!symbols.includes(ce.symbol)) continue
          if (sub.interval && sub.interval !== ce.interval) continue
        }
        targets.push(id)
      }
      return targets
    },
  }
}
