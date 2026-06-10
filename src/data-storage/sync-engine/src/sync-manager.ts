import type { SyncSource, SyncReport, CryptoRawRow, ARawRow } from './source/base'
import type { SyncConfig, ExchangeConfig } from './config'
import { SyncStateManager } from './sync-state'
import { DuckDBWriter, type CryptoKlineRow, type AKlineRow } from './sink/db-writer'
import { getEligibleIntervals } from './sync-eligibility'

/**
 * 同步管理器。
 * 协调从数据源拉取数据 → 写入 DuckDB → 更新同步进度的完整流程。
 */
export class SyncManager {
  /**
   * @param config - 同步配置
   * @param state - 同步状态管理器
   * @param db - DuckDB 写入器
   */
  constructor(
    private config: SyncConfig,
    private state: SyncStateManager,
    private db: DuckDBWriter,
  ) {}

  /**
   * 执行同步。
   *
   * @param exchange - 可选，指定只同步某个数据源
   * @param interval - 可选，指定只同步某个周期
   * @param symbols - 可选，指定只同步某些标的（空数组或不传 = 全部）
   * @param full - 可选，true 时忽略增量状态，全量回填
   * @returns 各数据源的同步报告
   */
  async run(
    exchange?: string,
    interval?: string,
    symbols?: string[],
    full?: boolean,
  ): Promise<SyncReport[]> {
    const reports: SyncReport[] = []
    const entries = Object.entries(this.config.exchanges)
      .filter(([key]) => !exchange || key === exchange)
      .filter(([, val]) => val.enabled)

    for (const [exName, exCfg] of entries) {
      const report = await this.syncExchange(exName, exCfg, interval, symbols, full)
      reports.push(report)
    }
    return reports
  }

  /**
   * 自动同步模式：按周期顺序逐一同步。
   *
   * 流程：
   * 1. 筛选启用了 autoSync 的交易所
   * 2. 对每个交易所，通过 getEligibleIntervals 判断需要同步的周期
   * 3. 按周期从小到大的顺序逐个调用 syncExchange
   *
   * @param exchange - 可选，只同步指定交易所
   * @param symbols - 可选，只同步指定标的
   * @returns 各数据源的同步报告
   */
  async runAuto(
    exchange?: string,
    symbols?: string[],
  ): Promise<SyncReport[]> {
    const reports: SyncReport[] = []
    const entries = Object.entries(this.config.exchanges)
      .filter(([key]) => !exchange || key === exchange)
      .filter(([, val]) => val.enabled && val.autoSync?.enabled)

    for (const [exName, exCfg] of entries) {
      const autoCfg = exCfg.autoSync!
      const now = Date.now()

      const optionsMap = autoCfg.minIntervalMs
        ? Object.fromEntries(
            Object.entries(autoCfg.minIntervalMs).map(([k, v]) => [k, { minIntervalMs: v }]),
          )
        : undefined

      const eligible = getEligibleIntervals(
        exCfg.intervals,
        (inv) => this.state.getEarliestIntervalSync(exName, inv),
        now,
        optionsMap,
      )

      if (eligible.length === 0) {
        console.log(`[${exName}] 所有周期均无需同步`)
        continue
      }

      for (const inv of eligible) {
        console.log(`[${exName}] ${inv} → 开始同步`)
        const report = await this.syncExchange(exName, exCfg, inv, symbols, false)
        reports.push(report)
        if (report.totalRowsInserted > 0) {
          console.log(`[${exName}] ${inv} → ✅ 新增 ${report.totalRowsInserted} 行`)
        } else {
          console.log(`[${exName}] ${inv} → 跳过（无新数据）`)
        }
      }
    }

    return reports
  }

  /**
   * 同步单个数据源的所有标的和周期。
   *
   * @param exName - 数据源名称
   * @param exCfg - 数据源配置
   * @param intervalFilter - 可选，只同步指定周期
   * @param symbolsFilter - 可选，标的白名单列表
   * @param full - 可选，true 时全量回填而非增量
   */
  private async syncExchange(
    exName: string,
    exCfg: ExchangeConfig,
    intervalFilter?: string,
    symbolsFilter?: string[],
    full?: boolean,
  ): Promise<SyncReport> {
    const startTime = Date.now()
    const report: SyncReport = {
      exchange: exName,
      symbolCount: 0,
      totalRowsInserted: 0,
      totalDurationMs: 0,
      errors: [],
    }

    const factory = SyncManager.factories.get(exName)
    if (!factory) {
      report.errors.push({ symbol: '*', interval: '*', error: `未注册 source: ${exName}` })
      report.totalDurationMs = Date.now() - startTime
      return report
    }

    const source = factory({})
    await source.connect({})
    const intervals = exCfg.intervals.filter(i => !intervalFilter || i === intervalFilter)

    try {
      let symbols = await source.fetchSymbols()
      // 如果传了 symbolsFilter，取交集
      if (symbolsFilter && symbolsFilter.length > 0) {
        symbols = symbols.filter(s => symbolsFilter.includes(s))
      }
      report.symbolCount = symbols.length

      const maxConcurrent = exCfg.backfill.maxConcurrent
      for (let i = 0; i < symbols.length; i += maxConcurrent) {
        const batch = symbols.slice(i, i + maxConcurrent)
        await Promise.all(
          batch.map(async symbol => {
            for (const inv of intervals) {
              await this.syncSymbol(source, exName, symbol, inv, report, full)
            }
          }),
        )
      }
    } catch (err) {
      report.errors.push({ symbol: '*', interval: '*', error: String(err) })
    }

    report.totalDurationMs = Date.now() - startTime
    return report
  }

  /**
   * 同步单个标的的单个周期数据。
   *
   * 自动分页：当历史数据超过单次 API 请求上限时，以当前页最早蜡烛时间戳
   * 作为下一页的上界，逐页拉取直到 API 返回空。
   *
   * @param source - 数据源适配器
   * @param exchange - 数据源名称
   * @param symbol - 标的 ID
   * @param interval - K 线周期
   * @param report - 同步报告（副作用写入）
   * @param full - 可选，true 时忽略已同步状态，全量回填
   */
  private async syncSymbol(
    source: SyncSource,
    exchange: string,
    symbol: string,
    interval: string,
    report: SyncReport,
    full?: boolean,
  ): Promise<void> {
    try {
      // full 模式下重置已同步状态，强制从最早时间拉取
      if (full) {
        this.state.resetSession(exchange, symbol, interval)
      }
      const lastTs = this.state.getLastTimestamp(exchange, symbol, interval)
      let from = lastTs > 0 ? lastTs + 1 : 0
      let to = Date.now()

      if (from >= to) return

      let totalFetched = 0
      let latestTs = 0

      while (from < to) {
        const rawRows = await source.fetchKlines(symbol, interval, from, to)
        if (rawRows.length === 0) break

        if (source.kind === 'a-stock') {
          const aRows: AKlineRow[] = (rawRows as ARawRow[]).map(r => ({
            instrumentId: symbol,
            interval,
            dateClosed: r.dateClosed,
            open: r.open,
            high: r.high,
            low: r.low,
            close: r.close,
            volume: r.volume,
            amount: r.amount ?? 0,
            adjustFlag: r.adjustFlag ?? 'none',
            changeRatio: r.changeRatio ?? null,
            turnoverRate: r.turnoverRate ?? null,
            tradeDays: r.tradeDays ?? null,
          }))
          await this.db.insertAStock(aRows)
        } else {
          const cRows: CryptoKlineRow[] = (rawRows as CryptoRawRow[]).map(r => ({
            exchange,
            symbol,
            interval,
            timestampStart: r.timestampStart,
            open: r.open,
            high: r.high,
            low: r.low,
            close: r.close,
            volume: r.volume,
            quoteVolume: r.quoteVolume,
            tradesCount: r.tradesCount,
            takerBuyVolume: r.takerBuyVolume,
            takerBuyQuote: r.takerBuyQuote,
            openInterest: r.openInterest,
            isComplete: r.isComplete,
          }))
          await this.db.insertCrypto(cRows)
        }

        const oldestInBatch = Math.min(...rawRows.map(r => r.timestampStart))
        const newestInBatch = Math.max(...rawRows.map(r => r.timestampStart))

        totalFetched += rawRows.length
        latestTs = Math.max(latestTs, newestInBatch)
        to = oldestInBatch // 向前缩小时间窗口，请求更早的数据
      }

      if (totalFetched > 0) {
        this.state.updateSession(exchange, symbol, interval, latestTs, totalFetched)
        report.totalRowsInserted += totalFetched
      }
    } catch (err) {
      report.errors.push({ symbol, interval, error: String(err) })
    }
  }

  /** Source 工厂注册表 */
  private static factories = new Map<string, (cfg: Record<string, unknown>) => SyncSource>()

  /**
   * 注册数据源工厂。
   *
   * @param exchange - 交易所标识
   * @param factory - 工厂函数，接收配置返回 SyncSource 实例
   */
  static registerSource(exchange: string, factory: (cfg: Record<string, unknown>) => SyncSource): void {
    this.factories.set(exchange, factory)
  }
}
