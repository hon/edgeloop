import type { SyncSource, ARawRow } from '../base'
import { TickFlowClient } from './client'
import { compactKlineToRows } from './mappers'
import { getAStockSuffix } from './stock-code-utils'
import type { TickFlowClientConfig, Instrument } from './types'

/**
 * TickFlow（A 股）同步数据源适配器。
 *
 * 实现 {@link SyncSource} 接口，直连 TickFlow HTTP API，不再经过 DataSourcePlugin。
 * 直接将 API 原始数据映射为 {@link ARawRow}，由 SyncManager 写入 DuckDB。
 *
 * @example
 * ```ts
 * const adapter = new TickFlowAdapter({ apiKey: '...' })
 * await adapter.connect({})
 * const symbols = await adapter.fetchSymbols()
 * const rows = await adapter.fetchKlines('600519', '1d', from, to)
 * ```
 */
export class TickFlowAdapter implements SyncSource {
  /** 交易所标识 */
  readonly exchange = 'TICKFLOW'
  /** 数据类型，路由到 A 股 DuckDB 表 */
  readonly kind = 'a-stock' as const
  private client: TickFlowClient

  /**
   * @param config - TickFlow 客户端配置，含 API Key
   */
  constructor(config: TickFlowClientConfig) {
    this.client = new TickFlowClient(config)
  }

  /** 无需额外连接操作（TickFlowClient 已在构造时初始化） */
  async connect(_config: Record<string, unknown>): Promise<void> {
    // TickFlowClient 无需连接操作
  }

  /**
   * 获取上海和深圳交易所的全部 A 股标的列表。
   *
   * @returns 证券代码列表
   */
  async fetchSymbols(): Promise<string[]> {
    const [sh, sz] = await Promise.all([
      this.client.getExchangeInstruments('SH', 'stock'),
      this.client.getExchangeInstruments('SZ', 'stock'),
    ])
    return [...sh, ...sz].map((i: Instrument) => i.symbol)
  }

  /**
   * 拉取 K 线数据并直接映射为 ARawRow。
   *
   * @param symbol - 证券代码（如 '600519'）
   * @param interval - K 线周期
   * @param from - 起始时间戳（Unix ms）
   * @param to - 结束时间戳（Unix ms）
   * @returns ARawRow 数组
   */
  async fetchKlines(
    symbol: string,
    interval: string,
    from: number,
    to: number,
  ): Promise<ARawRow[]> {
    const data = await this.client.getKlines({
      symbol: getAStockSuffix(symbol),
      period: interval,
      from,
      to,
    })
    return compactKlineToRows(data, interval)
  }

  /**
   * 批量拉取多个标的的 K 线数据。
   *
   * 仅在 TickFlow adapter 中实现，不支持批量查询的数据源不提供此方法。
   * SyncManager 通过 `typeof source.fetchKlinesBatch === 'function'` 判断是否走批量模式。
   *
   * @param symbols - 证券代码列表（不含交易所后缀）
   * @param interval - K 线周期
   * @param options - 可选查询参数（from、to、count、adjust）
   * @returns 每个标的的 ARawRow 数组映射
   */
  async fetchKlinesBatch(
    symbols: string[],
    interval: string,
    options?: { from?: number; to?: number; count?: number; adjust?: string },
  ): Promise<Record<string, ARawRow[]>> {
    const symbolsWithSuffix = symbols.map(s => getAStockSuffix(s))
    const result = await this.client.getKlinesBatch(symbolsWithSuffix, interval, {
      count: options?.count,
      startTime: options?.from,
      endTime: options?.to,
      adjust: options?.adjust,
    })

    const output: Record<string, ARawRow[]> = {}
    for (const [symWithSuffix, compact] of Object.entries(result)) {
      // A 股不同交易所的代码段不重叠，去掉后缀后符号唯一
      const bareSymbol = symWithSuffix.split('.')[0]
      output[bareSymbol] = compactKlineToRows(compact, interval)
    }
    return output
  }

  /** TickFlowClient 为无状态 HTTP，无需断开操作 */
  async disconnect(): Promise<void> {
    // TickFlowClient 无状态，无需断开
  }
}
