export interface SymbolDescriptor {
  exchange: string
  base: string
  quote?: string
  suffix?: string
}

export function parseSymbol(s: string): SymbolDescriptor {
  const [exchange, rest] = s.split(':')
  const parts = rest.split('/')
  const result: SymbolDescriptor = { exchange, base: parts[0] }
  if (parts.length > 1) result.quote = parts[1]
  return result
}
