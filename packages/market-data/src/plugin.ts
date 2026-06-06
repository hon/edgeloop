import type { Observable } from 'rxjs'
import type { MarketDataEvent, HistoricalQuery, SymbolDescriptor } from '@hon/trading-agents-types'

export interface DataSourcePlugin {
  id: string
  availableSymbols(): Promise<SymbolDescriptor[]>
  connect(config: Record<string, unknown>): Promise<void>
  disconnect(): Promise<void>
  subscribe(symbol: string): Observable<MarketDataEvent>
  unsubscribe(symbol: string): void
  fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]>
}
