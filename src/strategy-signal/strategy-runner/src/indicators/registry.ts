import type { Indicator } from './types'

export const indicatorRegistry = new Map<string, Indicator>()

export function registerIndicator(indicator: Indicator): void {
  if (indicatorRegistry.has(indicator.id)) {
    throw new Error(`Indicator "${indicator.id}" is already registered`)
  }
  indicatorRegistry.set(indicator.id, indicator)
}

export function getIndicator(id: string): Indicator {
  const ind = indicatorRegistry.get(id)
  if (!ind) throw new Error(`Unknown indicator: "${id}"`)
  return ind
}
