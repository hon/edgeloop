import type { Strategy } from './types'

export const strategyRegistry = new Map<string, Strategy>()

export function registerStrategy(strategy: Strategy): void {
  if (strategyRegistry.has(strategy.id)) {
    throw new Error(`Strategy "${strategy.id}" is already registered`)
  }
  strategyRegistry.set(strategy.id, strategy)
}

export function unregisterStrategy(id: string): void {
  strategyRegistry.delete(id)
}

export function getStrategy(id: string): Strategy | undefined {
  return strategyRegistry.get(id)
}

export function listStrategies(): Strategy[] {
  return [...strategyRegistry.values()]
}
