export interface SymbolManager {
  attach(strategyId: string, symbols: string[]): void
  updateSymbols(strategyId: string, symbols: string[]): void
  getSymbols(strategyId: string): string[]
}

export function createSymbolManager(): SymbolManager {
  const map = new Map<string, string[]>()

  return {
    attach(id, symbols) {
      const existing = map.get(id) ?? []
      map.set(id, [...new Set([...existing, ...symbols])])
    },
    updateSymbols(id, symbols) {
      map.set(id, [...symbols])
    },
    getSymbols(id) {
      return map.get(id) ?? []
    },
  }
}
