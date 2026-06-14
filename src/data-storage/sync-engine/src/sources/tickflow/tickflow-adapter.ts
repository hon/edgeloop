import type { SyncSource, ARawRow } from '../../source/base'
import { TickFlowClient } from './client'
import { compactKlineToRows } from './mappers'
import { getAStockSuffix } from './stock-code-utils'
import type { TickFlowClientConfig, Instrument, SymbolFilter } from './types'

/**
 * 将 K 线周期字符串转为毫秒数。
 *
 * 支持的格式: {number}{unit}，如 1m、5m、15m、30m、1h、4h、1D、1W。
 * 不支持的格式返回 undefined，由调用方兜底。
 *
 * @example
 * ```ts
 * intervalToMs('1D')  // 86_400_000
 * intervalToMs('1h')  // 3_600_000
 * intervalToMs('5m')  // 300_000
 * ```
 */
function intervalToMs(interval: string): number | undefined {
  const m = interval.match(/^(\d+)([mhdwDWM])$/)
  if (!m) return undefined
  const num = parseInt(m[1], 10)
  const unit = m[2]
  switch (unit) {
    case 'm': return num * 60_000
    case 'h': return num * 3_600_000
    case 'd': case 'D': return num * 86_400_000
    case 'w': case 'W': return num * 604_800_000
    case 'M': return num * 2_592_000_000
  }
}

/**
 * 根据时间范围和 K 线周期计算需要的 K 线根数。
 *
 * 逻辑：`ceil(时间差 / 周期毫秒) × 安全系数`。
 * 安全系数 1.5 用于覆盖：
 * - from/to 不与蜡烛边界对齐时多出的 1 根
 * - 跨交易所休市日时的非均匀蜡烛分布
 *
 * @returns 推荐 count 值，最少 1，最多 10000
 */
function calculateCount(from: number, to: number, interval: string): number {
  const intervalMs = intervalToMs(interval)
  if (!intervalMs) return 10000 // 兜底：无法解析周期时用 10000
  const duration = to - from
  if (duration <= 0) return 1
  const rawCount = Math.ceil(duration / intervalMs) * 1.5
  return Math.max(1, Math.min(10000, Math.ceil(rawCount)))
}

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
 * const rows = await adapter.fetchKlines('600519', '1D', from, to)
 * ```
 */
export class TickFlowAdapter implements SyncSource {
  /** 交易所标识 */
  readonly exchange = 'TICKFLOW'
  /** 数据类型，路由到 A 股 DuckDB 表 */
  readonly kind = 'a-stock' as const
  private client: TickFlowClient
  private symbolFilter?: SymbolFilter

  /**
   * @param config - TickFlow 客户端配置，含 API Key
   */
  constructor(config: TickFlowClientConfig) {
    this.client = new TickFlowClient(config)
    this.symbolFilter = config.symbolFilter
  }

  /**
   * 对 Instrument 应用过滤规则。
   * 无规则时不过滤（返回 true）。
   */
  private passFilter(inst: Instrument): boolean {
    if (!this.symbolFilter) return true
    const { codePrefixes, excludeNamePatterns, minListedDays } = this.symbolFilter
    if (codePrefixes && codePrefixes.length > 0) {
      // Instrument.code 是内部编码，真实证券代码在 symbol 中（如 "600519.SH"）
      const stockCode = inst.symbol.split('.')[0]
      const match = codePrefixes.some(p => stockCode.startsWith(p))
      if (!match) return false
    }
    if (excludeNamePatterns && excludeNamePatterns.length > 0) {
      const matched = excludeNamePatterns.some(p => inst.name.includes(p))
      if (matched) return false
    }
    if (minListedDays !== undefined && inst.ext?.listing_date) {
      const listingDate = new Date(inst.ext.listing_date as string)
      const ageDays = (Date.now() - listingDate.getTime()) / 86_400_000
      if (ageDays < minListedDays) return false
    }
    return true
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
    const all = [...sh, ...sz]
    if (this.symbolFilter) {
      const filtered = all.filter(i => this.passFilter(i))
      const skipped = all.length - filtered.length
      if (skipped > 0) {
        console.log(`[TICKFLOW] 过滤: ${all.length} → ${filtered.length} 个标的（跳过 ${skipped} 个）`)
      }
    }
    return all.filter(i => this.passFilter(i)).map(i => i.symbol.split('.')[0])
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
    const count = calculateCount(from, to, interval)
    const data = await this.client.getKlines({
      symbol: getAStockSuffix(symbol),
      period: interval,
      count, // TickFlow API 忽略 from/to，用 count 获取足够历史数据后在客户端过滤
    })
    const allRows = compactKlineToRows(data, interval)
    // TickFlow API 不支持按时间范围过滤，在客户端侧过滤
    return allRows.filter(r => r.timestampStart >= from && r.timestampStart < to)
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
    // 如果调用方未传 count，根据时间范围自动计算最优值
    const autoCount = (options?.from !== undefined && options?.to !== undefined)
      ? calculateCount(options.from, options.to, interval)
      : 10000
    const result = await this.client.getKlinesBatch(symbolsWithSuffix, interval, {
      count: options?.count ?? autoCount,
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
