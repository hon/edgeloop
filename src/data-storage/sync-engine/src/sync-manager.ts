import type { SyncSource, SyncReport, CryptoRawRow, ARawRow, SyncSourceWithBatch } from './source/base'
import { hasFetchKlinesBatch } from './source/base'
import type { SyncConfig, ExchangeConfig } from './config'
import { SyncStateManager } from './sync-state'
import type { DbWriter } from './sink/types'
import type { CryptoKlineRow, AKlineRow } from './sink/schema'
import { getEligibleIntervals } from './sync-eligibility'

/** 将 K 线周期转为毫秒，不了解的格式返回 undefined */
/**
 * 将毫秒转为人类可读的时长字符串。
 *
 * @param ms - 毫秒数
 * @returns 如 `"35分钟"`、`"1小时20分钟"`、`"2秒"`
 */
function formatDuration(ms: number): string {
  if (ms < 1000) return '<1秒'
  const seconds = Math.round(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const remainMin = minutes % 60
  const remainSec = seconds % 60

  if (hours > 0) {
    return remainMin > 0 ? `${hours}小时${remainMin}分钟` : `${hours}小时`
  }
  if (minutes > 0) {
    return remainSec > 0 ? `${minutes}分钟${remainSec}秒` : `${minutes}分钟`
  }
  return `${seconds}秒`
}

function parseIntervalMs(interval: string): number | undefined {
  const m = interval.match(/^(\d+)([smhdwMDW])$/)
  if (!m) return undefined
  const num = parseInt(m[1], 10)
  switch (m[2]) {
    case 's': return num * 1000
    case 'm': return num * 60_000
    case 'h': return num * 3_600_000
    case 'd': case 'D': return num * 86_400_000
    case 'w': case 'W': return num * 604_800_000
    case 'M': return num * 2_592_000_000
  }
}

/**
 * 格式化日志时间戳。
 *
 * 输出格式：`YYYY-MM-DD HH:mm:ss`，精确到秒，使用本地时区。
 *
 * @param date - 日期对象
 * @returns 格式化后的时间戳字符串
 */
function formatLogTimestamp(date: Date): string {
  const Y = date.getFullYear()
  const M = String(date.getMonth() + 1).padStart(2, '0')
  const D = String(date.getDate()).padStart(2, '0')
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  const s = String(date.getSeconds()).padStart(2, '0')
  return `${Y}-${M}-${D} ${h}:${m}:${s}`
}

/**
 * 格式化标的名称标签。
 *
 * 如果数据源实现了 `getSymbolName` 且有名称信息，返回 `平安银行(000001)` 格式；
 * 否则仅返回代码 `000001`。
 *
 * @param source - 数据源适配器
 * @param symbol - 标的代码
 * @returns 格式化后的名称标签
 */
function formatSymbolName(source: SyncSource, symbol: string): string {
  if (typeof source.getSymbolName === 'function') {
    const name = source.getSymbolName(symbol)
    return name ? `${name}(${symbol})` : symbol
  }
  return symbol
}

/**
 * 同步管理器。
 * 协调从数据源拉取数据 → 写入数据库 → 更新同步进度的完整流程。
 * 支持通过 DbWriter 接口注入 DuckDB 或 PostgreSQL 写入后端。
 */
export class SyncManager {
  /**
   * @param config - 同步配置
   * @param state - 同步状态管理器
   * @param db - 数据库写入器（DbWriter 接口，支持 DuckDB/PostgreSQL）
   * @param onLog - 可选，每次输出日志行时触发的回调，用于实时流式输出（如 SSE）
   * @param abortSignal - 可选，外部 AbortSignal。当 signal.aborted 为 true 时，
   *                       SyncManager 会在当前批次处理完成后安全停止并保存 checkpoint。
   */
  constructor(
    private config: SyncConfig,
    private state: SyncStateManager,
    private db: DbWriter,
    private onLog?: (line: string) => void,
    private abortSignal?: AbortSignal,
  ) {}

  /** 记录日志并通过 onLog 回调推送（如有），输出到 stdout */
  private log(message: string): void {
    const ts = formatLogTimestamp(new Date())
    const line = `[${ts}] ${message}`
    console.log(line)
    this.onLog?.(line)
  }

  /** 记录进度日志并通过 onLog 回调推送，输出到 stderr（无缓冲，适合重定向到文件） */
  private logProgress(message: string): void {
    const ts = formatLogTimestamp(new Date())
    const line = `[${ts}] ${message}`
    console.error(line)
    this.onLog?.(line)
  }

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
      let report: SyncReport
      // 全量回填 + 配置了 batchSize → 尝试走批量模式
      if (full && exCfg.backfill.batchSize && exCfg.backfill.batchSize > 0) {
        report = await this.syncExchangeBatch(exName, exCfg, full, interval, symbols)
      } else {
        report = await this.syncExchange(exName, exCfg, interval, symbols, full)
      }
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
      // 上面 filter 已检查 enabled && autoSync?.enabled，此处 autoSync 必不为 undefined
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
        this.log(`[${exName}] 所有周期均无需同步`)
        continue
      }

      for (const inv of eligible) {
        this.log(`[${exName}] ${inv} → 开始同步`)
        const report = await this.syncExchange(exName, exCfg, inv, symbols, false)
        reports.push(report)
        if (report.totalRowsInserted > 0) {
          this.log(`[${exName}] ${inv} → ✅ 新增 ${report.totalRowsInserted} 行`)
        } else {
          this.log(`[${exName}] ${inv} → 跳过（无新数据）`)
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

    const source = factory({ symbolFilter: exCfg.symbolFilter })
    await source.connect({})
    const intervals = exCfg.intervals.filter(i => !intervalFilter || i === intervalFilter)

    try {
      let symbols = await source.fetchSymbols()
      // 将标的名称持久化到 stock_info 表（供 Scanner 展示中文名称）
      if (source.getSymbolName) {
        const stockInfoRows: Array<{ instrumentId: string; dataSource: string; stockName: string | null; listDate: null; delistDate: null; market: null; industry: null; status: null }> = []
        for (const s of symbols) {
          const name = source.getSymbolName(s)
          if (name) stockInfoRows.push({ instrumentId: s, dataSource: exName, stockName: name, listDate: null, delistDate: null, market: null, industry: null, status: null })
        }
        if (stockInfoRows.length > 0) await this.db.insertStockInfo(stockInfoRows)
      }
      // 如果传了 symbolsFilter，取交集
      if (symbolsFilter && symbolsFilter.length > 0) {
        symbols = symbols.filter(s => symbolsFilter.includes(s))
      }
      report.symbolCount = symbols.length

      // 非全量模式：跳过所有 interval 均已同步完成的标的，实现断点续传
      if (!full) {
        const before = symbols.length
        symbols = symbols.filter(s => !this.state.hasCompletedIntervals(exName, s, intervals))
        const skipped = before - symbols.length
        if (skipped > 0) {
          this.log(`[${exName}] 断点续传: ${before} → ${symbols.length} 个标的（跳过 ${skipped} 个已完成的）`)
        }
      }

      const totalSymbols = symbols.length
      const maxConcurrent = exCfg.backfill.maxConcurrent
      for (let i = 0; i < totalSymbols; i += maxConcurrent) {
        // 检查外部中止信号 — 安全停止在当前批次边界
        if (this.abortSignal?.aborted) {
          this.log(`[${exName}] 同步被暂停，已处理 ${i}/${totalSymbols} 个标的`)
          break
        }
        const batch = symbols.slice(i, i + maxConcurrent)
        await Promise.all(
          batch.map(async symbol => {
            const nameTag = ` ${formatSymbolName(source, symbol)}`
            for (const inv of intervals) {
              this.log(`[${exName}]${nameTag} ${inv} → 开始同步`)
              await this.syncSymbol(source, exName, symbol, inv, report, full)
            }
          }),
        )
        // 每批完成即保存状态，确保断点续传 — updateSession 是各自独立的嵌套对象写操作，
        // 不存在同 key 并发写入，save() 序列化整个 state 树是原子的
        this.state.save()
        const processed = Math.min(i + maxConcurrent, totalSymbols)
        const pct = Math.round((processed / totalSymbols) * 100)
        // 预计剩余时间
        const elapsedMs = Date.now() - startTime
        let eta = ''
        if (elapsedMs > 3000 && processed > 0) {
          const rate = processed / elapsedMs // 标的/毫秒
          const remaining = totalSymbols - processed
          const estRemainingMs = remaining / rate
          eta = ` | 预计剩余 ${formatDuration(estRemainingMs)}`
        }
        this.logProgress(`[${exName}] 进度: ${processed}/${totalSymbols} (${pct}%) | 已插 ${report.totalRowsInserted} 行 | 错误 ${report.errors.length} 个${eta}`)
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      report.errors.push({ symbol: '*', interval: '*', error: errMsg })
      this.log(`[${exName}] 同步中止: ${errMsg}`)
    }

    report.totalDurationMs = Date.now() - startTime
    return report
  }

  /**
   * 批量回填单个交易所的全部标的。
   *
   * 要求 SyncSource 实现可选的 fetchKlinesBatch 方法。
   * 不支持的 source 自动降级到 per-symbol 增量同步。
   *
   * @param exName - 交易所标识
   * @param exCfg - 交易所配置
   * @param full - 是否全量回填
   * @returns 同步报告
   */
  private async syncExchangeBatch(
    exName: string,
    exCfg: ExchangeConfig,
    full?: boolean,
    intervalFilter?: string,
    symbolsFilter?: string[],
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

    const source = factory({ symbolFilter: exCfg.symbolFilter })
    await source.connect({})

    // Feature detection：仅当 source 支持批量查询时走批量模式
    if (!hasFetchKlinesBatch(source)) {
      return this.syncExchange(exName, exCfg, intervalFilter, symbolsFilter, full)
    }

    try {
      let symbols = await source.fetchSymbols()
      if (source.getSymbolName) {
        const rows: Array<{ instrumentId: string; dataSource: string; stockName: string | null; listDate: null; delistDate: null; market: null; industry: null; status: null }> = []
        for (const s of symbols) {
          const name = source.getSymbolName(s)
          if (name) rows.push({ instrumentId: s, dataSource: exName, stockName: name, listDate: null, delistDate: null, market: null, industry: null, status: null })
        }
        if (rows.length > 0) await this.db.insertStockInfo(rows)
      }
      // 如果传了 symbolsFilter，取交集
      if (symbolsFilter && symbolsFilter.length > 0) {
        symbols = symbols.filter(s => symbolsFilter.includes(s))
      }
      report.symbolCount = symbols.length

      const batchSize = exCfg.backfill.batchSize || 50
      const intervals = exCfg.intervals.filter(i => !intervalFilter || i === intervalFilter)

      // 全量回填时重置所有标的的会话状态
      if (full) {
        for (const symbol of symbols) {
          for (const inv of intervals) {
            this.state.resetSession(exName, symbol, inv)
          }
        }
      }

      // 每个 batch 所需的 count：日线 10000=~40 年；更短周期需按实际调整
      const countPerBatch = exCfg.backfill.countPerBatch ?? 10000

      for (let i = 0; i < symbols.length; i += batchSize) {
        // 检查外部中止信号 — 安全停止在当前批次边界
        if (this.abortSignal?.aborted) {
          this.log(`[${exName}] 批量同步被暂停，已处理 ${i}/${symbols.length} 个标的`)
          break
        }
        const batch = symbols.slice(i, i + batchSize)
        // 预计剩余时间
        let eta = ''
        const elapsedMs = Date.now() - startTime
        if (elapsedMs > 5000 && i > 0) {
          const rate = i / elapsedMs
          const remaining = symbols.length - i
          eta = ` | 预计剩余 ${formatDuration(remaining / rate)}`
        }
        // 构建当前批次标的名称列表
        const batchNames = batch.map(s => formatSymbolName(source, s)).join(', ')
        this.log(
          `[${exName}] 批次 ${Math.floor(i / batchSize) + 1}/${Math.ceil(symbols.length / batchSize)}`
          + ` | 标的 ${i + 1}-${Math.min(i + batchSize, symbols.length)}/${symbols.length}`
          + ` (${batchNames})`
          + ` | 已插 ${report.totalRowsInserted} 行${eta}`,
        )

        for (const inv of intervals) {
          try {
            const result = await (source as SyncSourceWithBatch).fetchKlinesBatch(batch, inv, {
              count: countPerBatch,
              adjust: exCfg.backfill.adjust,
            })

            for (const symbol of batch) {
              const rows = result[symbol]
              if (!rows || rows.length === 0) continue

              if (source.kind === 'a-stock') {
                const aRows: AKlineRow[] = (rows as ARawRow[]).map(r => ({
                  instrumentId: symbol,
                  dataSource: r.dataSource,
                  interval: inv,
                  dateClosed: r.dateClosed,
                  open: r.open, high: r.high, low: r.low, close: r.close,
                  volume: r.volume, amount: r.amount ?? 0,
                  adjustFlag: r.adjustFlag ?? 'none',
                  changeRatio: r.changeRatio ?? null,
                  turnoverRate: r.turnoverRate ?? null,
                  tradeDays: r.tradeDays ?? null,
                }))
                await this.db.insertAStock(aRows)
              } else {
                const cRows: CryptoKlineRow[] = (rows as CryptoRawRow[]).map(r => ({
                  exchange: exName,
                  symbol,
                  interval: inv,
                  timestampStart: r.timestampStart,
                  open: r.open, high: r.high, low: r.low, close: r.close,
                  volume: r.volume, quoteVolume: r.quoteVolume,
                  tradesCount: r.tradesCount, takerBuyVolume: r.takerBuyVolume,
                  takerBuyQuote: r.takerBuyQuote, openInterest: r.openInterest,
                  isComplete: r.isComplete,
                }))
                await this.db.insertCrypto(cRows)
              }

              const latestTs = rows.length > 0
                ? rows.reduce((max, r) => Math.max(max, r.timestampStart), rows[0].timestampStart)
                : 0
              this.state.updateSession(exName, symbol, inv, latestTs, rows.length)
              report.totalRowsInserted += rows.length
            }

            this.state.save() // 每组 interval 写入后立即保存
          } catch (err) {
            report.errors.push({ symbol: batch.join(','), interval: inv, error: err instanceof Error ? err.message : String(err) })
          }
        }
      }
    } catch (err) {
      report.errors.push({ symbol: '*', interval: '*', error: err instanceof Error ? err.message : String(err) })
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
      // 增量模式从 DB 查询最后时间戳（PG 是唯一真相源），而非 state 文件
      // full 模式置 0，从最早可用数据全量拉取
      const lastTs = full ? 0 : (await this.db.getMaxTimestamp(exchange, symbol, interval) ?? 0)
      const intervalMs = parseIntervalMs(interval)
      // 如果最后同步时间距现在不足一个周期，且 lastTs 不为 0，说明该周期的
      // 数据可能尚未产生变化（如日线昨天同步过，今天的新日线还未到时间）。
      // 跳过 API 调用，节省限流配额。
      if (lastTs > 0 && intervalMs !== undefined && lastTs + intervalMs > Date.now()) {
        return
      }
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
            dataSource: r.dataSource,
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

        const oldestInBatch = rawRows.reduce((min, r) => Math.min(min, r.timestampStart), rawRows[0].timestampStart)
        const newestInBatch = rawRows.reduce((max, r) => Math.max(max, r.timestampStart), rawRows[0].timestampStart)

        totalFetched += rawRows.length
        latestTs = Math.max(latestTs, newestInBatch)
        to = oldestInBatch // 向前缩小时间窗口，请求更早的数据
      }

      if (totalFetched > 0) {
        this.state.updateSession(exchange, symbol, interval, latestTs, totalFetched)
        report.totalRowsInserted += totalFetched
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      report.errors.push({ symbol, interval, error: errMsg })
      this.log(`[${exchange}] ${symbol} ${interval} → ❌ ${errMsg}`)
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

  /**
   * 获取所有已注册的数据源名称列表。
   *
   * @returns 已注册的数据源名称数组
   */
  static getRegisteredSources(): string[] {
    return Array.from(this.factories.keys())
  }
}
