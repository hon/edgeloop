import type { SyncSource, SyncReport, CryptoRawRow, ARawRow } from './source/base'
import type { SyncConfig, ExchangeConfig } from './config'
import { SyncStateManager } from './sync-state'
import { DuckDBWriter, type CryptoKlineRow, type AKlineRow } from './sink/db-writer'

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
   * @returns 各数据源的同步报告
   */
  async run(exchange?: string, interval?: string): Promise<SyncReport[]> {
    const reports: SyncReport[] = []
    const entries = Object.entries(this.config.exchanges)
      .filter(([key]) => !exchange || key === exchange)
      .filter(([, val]) => val.enabled)

    for (const [exName, exCfg] of entries) {
      const report = await this.syncExchange(exName, exCfg, interval)
      reports.push(report)
    }
    return reports
  }

  /**
   * 同步单个数据源的所有标的和周期。
   *
   * @param exName - 数据源名称
   * @param exCfg - 数据源配置
   * @param intervalFilter - 可选，只同步指定周期
   */
  private async syncExchange(
    exName: string,
    exCfg: ExchangeConfig,
    intervalFilter?: string,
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
      const symbols = await source.fetchSymbols()
      report.symbolCount = symbols.length

      const maxConcurrent = exCfg.backfill.maxConcurrent
      for (let i = 0; i < symbols.length; i += maxConcurrent) {
        const batch = symbols.slice(i, i + maxConcurrent)
        await Promise.all(
          batch.map(async symbol => {
            for (const inv of intervals) {
              await this.syncSymbol(source, exName, symbol, inv, report)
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
   * @param source - 数据源适配器
   * @param exchange - 数据源名称
   * @param symbol - 标的 ID
   * @param interval - K 线周期
   * @param report - 同步报告（副作用写入）
   */
  private async syncSymbol(
    source: SyncSource,
    exchange: string,
    symbol: string,
    interval: string,
    report: SyncReport,
  ): Promise<void> {
    try {
      const lastTs = this.state.getLastTimestamp(exchange, symbol, interval)
      const from = lastTs > 0 ? lastTs + 1 : 0
      const to = Date.now()

      if (from >= to) return

      const rawRows = await source.fetchKlines(symbol, interval, from, to)
      if (rawRows.length === 0) return

      if (exchange === 'TICKFLOW') {
        const aRows: AKlineRow[] = (rawRows as unknown as Record<string, unknown>[]).map(r => ({
          instrumentId: symbol,
          interval,
          dateClosed: (r.dateClosed as string) ?? new Date(r.timestampStart as number).toISOString().slice(0, 10),
          open: r.open as number,
          high: r.high as number,
          low: r.low as number,
          close: r.close as number,
          volume: r.volume as number,
          amount: (r.amount as number) ?? 0,
          adjustFlag: (r.adjustFlag as string) ?? 'none',
          changeRatio: (r.changeRatio as number | null) ?? null,
          turnoverRate: (r.turnoverRate as number | null) ?? null,
          tradeDays: (r.tradeDays as number | null) ?? null,
        }))
        await this.db.insertAStock(aRows)
      } else {
        const cRows: CryptoKlineRow[] = (rawRows as unknown as CryptoRawRow[]).map(r => ({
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

      const lastRowTs = Math.max(...rawRows.map(r => r.timestampStart))
      this.state.updateSession(exchange, symbol, interval, lastRowTs, rawRows.length)
      report.totalRowsInserted += rawRows.length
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
