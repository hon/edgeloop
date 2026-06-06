import type { HistoricalQuery, MarketDataEvent, SymbolDescriptor } from '@hon/trading-agents-types'
import type { Observable } from 'rxjs'

/**
 * 数据源插件接口。
 *
 * 所有市场数据源插件（OKX、TickFlow 等）须实现此接口，
 * 通过 `Registry` 注册后统一使用。
 *
 * 生命周期：
 * 1. `connect()` — 建立连接
 * 2. `availableSymbols()` — 获取可订阅标的
 * 3. `subscribe()` / `unsubscribe()` — 实时数据流（可选）
 * 4. `fetchHistorical()` — 查询历史数据
 * 5. `disconnect()` — 断开连接
 */
export interface DataSourcePlugin {
  /** 插件唯一标识，如 `'okx'`, `'tickflow'` */
  id: string

  /** 获取该数据源支持的全部交易对 */
  availableSymbols(): Promise<SymbolDescriptor[]>

  /** 建立连接，`config` 为运行时传入的连接参数 */
  connect(config: Record<string, unknown>): Promise<void>

  /** 断开连接并释放资源 */
  disconnect(): Promise<void>

  /**
   * 订阅实时市场数据。
   *
   * 返回一个 RxJS Observable，每次数据到达时 emit `MarketDataEvent`。
   * 若数据源不支持实时订阅，可 `throwError`。
   */
  subscribe(symbol: string): Observable<MarketDataEvent>

  /** 取消订阅指定交易对的实时数据 */
  unsubscribe(symbol: string): void

  /** 查询历史市场数据 */
  fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]>
}
