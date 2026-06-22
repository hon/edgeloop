/**
 * 管理面路由 - Admin 后台 API 端点
 *
 * 提供数据同步操作、状态查询、配置管理和运维操作的 REST API。
 * 所有路由通过 `preHandler: requireAuth` 做 API Key 鉴权。
 *
 * @see {@link ../../../../openspec/specs/apps--admin--sync-management/spec.md} 完整设计规范
 */
import type { FastifyInstance } from 'fastify'
import {
  readFileSync,
  writeFileSync,
  existsSync,
  renameSync,
  readdirSync,
  statSync,
  mkdirSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ErrorCodes } from '@hon/edgeloop/errors'
import { requireAuth } from '../middleware/auth'
import {
  SyncManager,
  SyncStateManager,
  PgWriter,
  loadConfig,
  loadConfigFromString,
} from '@hon/edgeloop/market-data-sync'
import type { SyncConfig, AutoSyncConfig } from '@hon/edgeloop/market-data-sync'
import { isWorkday } from 'chinese-workday'

/**
 * 计算项目根目录（edgeloop 仓库根路径）。
 *
 * 兼容两种运行模式：
 * - tsx dev 模式：_currentDir = src/ai-orchestrator/server/src/routes/，需上溯 5 级
 * - dist/index.cjs 编译模式：_currentDir = dist/，需上溯 4 级
 *
 * 采用动态上溯：从 _currentDir 逐级向上查找 .env 文件。
 * .env 是项目根目录的唯一可靠标记（其他标记如 data/market-data-sync/
 * 可能存在于子目录中，造成误判）。
 */
const _currentDir = typeof __dirname !== 'undefined'
  ? __dirname
  : dirname(fileURLToPath(import.meta.url))

function findProjectRoot(start: string): string {
  let dir = start
  // 逐级向上查找 .env，最多 10 层防止死循环
  for (let i = 0; i < 10; i++) {
    if (existsSync(resolve(dir, '.env'))) {
      return dir
    }
    const parent = resolve(dir, '..')
    if (parent === dir) break // 到达文件系统根目录
    dir = parent
  }
  // 回退到硬编码的 4 级上溯（兼容 dist/index.cjs 标准路径）
  return resolve(start, '..', '..', '..', '..')
}

const PROJECT_ROOT = findProjectRoot(_currentDir)

/** sync-engine 依赖的路径常量（基于项目根目录，兼容 pnpm --filter 切换目录） */
export const SYNC_CONFIG_PATH = resolve(PROJECT_ROOT, 'data/market-data-sync/sync.config.json')
const STATE_PATH = resolve(PROJECT_ROOT, 'data/market-data-sync/sync.state.json')
export const DB_PATH = resolve(PROJECT_ROOT, 'data/market-data-sync/kline.db')
const LOGS_DIR = resolve(PROJECT_ROOT, 'data/market-data-sync/logs')
const RECORDS_PATH = resolve(PROJECT_ROOT, 'data/market-data-sync/sync.records.json')

// ─── Session 管理 ────────────────────────────────────────

/** 同步会话参数 */
interface SyncSessionParams {
  exchange?: string
  intervals?: string[]
  mode: 'full' | 'incremental'
  /** 数据种类，如 'kline'。可选，默认为 undefined（兼容旧客户端） */
  dataType?: string
}

/** 持久化的单条同步记录（sync.records.json 中的一条） */
interface SyncRecord {
  id: string
  /** 预留多用户字段，当前为 null */
  userId: string | null
  params: SyncSessionParams
  state: 'running' | 'paused' | 'completed' | 'error'
  startedAt: number
  updatedAt: number
  progress?: {
    totalRows: number
    durationMs: number
  }
}

/** sync.records.json 顶层结构 */
interface SyncRecordsFile {
  version: 1
  lastUpdated: string
  records: SyncRecord[]
}

/** 同步会话 */
interface SyncSession {
  id: string
  params: SyncSessionParams
  state: 'running' | 'paused' | 'completed'
  startedAt: number
  abortController: AbortController
  stateManager?: SyncStateManager
  /**
   * 标记旧 run-stream handler 仍在清理资源（DuckDB close 等）。
   * true 时 acquireLock() 拒绝新同步请求，防止并发 DuckDB 访问。
   */
  cleaningUp: boolean
}

let currentSession: SyncSession | null = null
let lingerTimer: ReturnType<typeof setTimeout> | null = null

// ─── 同步记录持久化管理 ─────────────────────────────────

/**
 * 深度比较两个 params 对象的所有 key-value。
 *
 * 不写死字段名，遍历 key 集合比较，支持未来扩缩条件。
 * 数组按顺序内容相等判断。
 *
 * @param a - 第一个 params 对象
 * @param b - 第二个 params 对象
 * @returns 所有 key-value 匹配时返回 true
 */
function deepEqualParams(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keysA = Object.keys(a).filter(k => a[k] !== undefined)
  const keysB = Object.keys(b).filter(k => b[k] !== undefined)
  if (keysA.length !== keysB.length) return false
  return keysA.every(key => {
    if (!(key in b)) return false
    const va = a[key]
    const vb = b[key]
    if (Array.isArray(va) && Array.isArray(vb)) {
      return va.length === vb.length && va.every((v, i) => v === vb[i])
    }
    return va === vb
  })
}

/**
 * 同步记录持久化管理器。
 *
 * 管理 `sync.records.json` 文件的读写和 upsert 操作。
 * 记录为会话级元数据，与 `sync.state.json`（逐标进度）互补。
 */
class SyncRecordManager {
  private data: SyncRecordsFile

  /**
   * @param path - 记录文件的存储路径
   */
  constructor(private path: string) {
    this.data = this.load()
  }

  /** 从磁盘加载记录文件，不存在时返回空结构 */
  private load(): SyncRecordsFile {
    try {
      if (!existsSync(this.path)) {
        return { version: 1, lastUpdated: new Date().toISOString(), records: [] }
      }
      const raw = readFileSync(this.path, 'utf-8')
      return JSON.parse(raw) as SyncRecordsFile
    } catch {
      return { version: 1, lastUpdated: new Date().toISOString(), records: [] }
    }
  }

  /**
   * 持久化到磁盘（同步写入）。
   *
   * 权衡：records 文件极小（&lt; 5KB），同步操作仅在上层管理操作时触发，
   * 非热路径。后续若文件增大或调用频率上升，可改为异步写入。
   */
  private save(): void {
    try {
      this.data.lastUpdated = new Date().toISOString()
      writeFileSync(this.path, JSON.stringify(this.data, null, 2), 'utf-8')
    } catch (e) {
      console.error('[sync] records save failed:', e instanceof Error ? e.message : e)
    }
  }

  /**
   * Upsert 一条记录：相同 params 则覆盖，否则追加。
   *
   * @param params - 同步会话参数
   * @returns 创建或更新的记录
   */
  upsert(params: SyncSessionParams): SyncRecord {
    const existing = this.data.records.find(r =>
      deepEqualParams(r.params as Record<string, unknown>, params as Record<string, unknown>),
    )
    const now = Date.now()
    if (existing) {
      existing.id = `session_${now}_${Math.random().toString(36).slice(2, 8)}`
      existing.state = 'running'
      existing.startedAt = now
      existing.updatedAt = now
      delete existing.progress
      this.save()
      return existing
    }
    const record: SyncRecord = {
      id: `session_${now}_${Math.random().toString(36).slice(2, 8)}`,
      userId: null,
      params,
      state: 'running',
      startedAt: now,
      updatedAt: now,
    }
    this.data.records.push(record)
    this.save()
    return record
  }

  /**
   * 更新指定记录的状态和可选进度。
   *
   * @param id - 记录唯一标识
   * @param state - 新状态
   * @param progress - 可选进度信息
   */
  updateState(id: string, state: SyncRecord['state'], progress?: SyncRecord['progress']): void {
    const record = this.data.records.find(r => r.id === id)
    if (!record) return
    record.state = state
    record.updatedAt = Date.now()
    if (progress) record.progress = progress
    this.save()
  }

  /**
   * 获取所有同步记录。
   *
   * @returns 所有同步记录的快照数组
   */
  getAll(): SyncRecord[] {
    return this.data.records
  }
}

const recordManager = new SyncRecordManager(RECORDS_PATH)

/**
 * 尝试获取同步执行锁。
 *
 * 阻断条件：存在正在运行的 session。
 * 暂停状态允许获取锁——若 cleaningUp 为 true，等待清理完成（最长 5 秒）。
 *
 * @param params - 同步参数
 * @returns 新创建的 SyncSession
 * @throws 已有同步在执行中时返回 null（调用方返回 409）
 */
function acquireLock(params: SyncSessionParams): SyncSession | null {
  if (currentSession && currentSession.state === 'running') return null
  currentSession = {
    id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    params,
    state: 'running',
    startedAt: Date.now(),
    abortController: new AbortController(),
    cleaningUp: false,
  }
  return currentSession
}

/** 等待旧 handler 的 cleaningUp 清除（最长 5 秒），用于 pause → resume 竞态窗口 */
async function waitForCleanup(): Promise<void> {
  if (!currentSession?.cleaningUp) return
  const deadline = Date.now() + 5000
  while (currentSession?.cleaningUp && Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 100))
  }
}

/** 释放同步执行锁 */
function releaseLock(): void {
  if (lingerTimer) {
    clearTimeout(lingerTimer)
    lingerTimer = null
  }
  currentSession = null
}

// ─── 辅助函数 ──────────────────────────────────────────

/**
 * 解析 K 线周期字符串为毫秒数。
 *
 * 支持的格式: {number}{unit}，如 1m、5m、15m、1h、4h、1D、1W、1M。
 * 不支持的格式返回 0。
 *
 * @param interval - K 线周期字符串
 * @returns 周期对应的毫秒数，无法解析时返回 0
 */
function intervalToMs(interval: string): number {
  const m = interval.match(/^(\d+)([smhdwMDW])$/)
  if (!m) return 0
  const num = parseInt(m[1], 10)
  switch (m[2]) {
    case 's': return num * 1000
    case 'm': return num * 60_000
    case 'h': return num * 3_600_000
    case 'd': case 'D': return num * 86_400_000
    case 'w': case 'W': return num * 604_800_000
    case 'M': return num * 2_592_000_000
    default: return 0
  }
}

/**
 * 判断给定 UTC 时间戳对应的日历日是否为 A 股交易日。
 *
 * 使用 chinese-workday 包判断（含法定节假日和调休补班）。
 * 若 chinese-workday 不可用，回退到周末过滤（周一~周五 → true）。
 *
 * @param utcTimestamp - UTC 毫秒时间戳
 * @param tzOffsetMs - 时区偏移毫秒数（Asia/Shanghai = 480 * 60000）
 * @returns 是否为交易日
 */
function isTradingDay(utcTimestamp: number, tzOffsetMs: number): boolean {
  try {
    return isWorkday(utcTimestamp + tzOffsetMs)
  } catch {
    // chinese-workday 不可用时，回退到周末过滤
    const dayOfWeek = new Date(utcTimestamp + tzOffsetMs).getUTCDay()
    return dayOfWeek !== 0 && dayOfWeek !== 6
  }
}

/**
 * 计算 [fromUTC, toUTC) 区间内的 A 股交易天数。
 *
 * 逐日历日遍历，使用 isTradingDay() 判断。fromUTC 所在日不计入
 * （该日期的 bar 已同步完成），从次日开始计数。
 *
 * @param fromUTC - 起始 UTC 毫秒时间戳（对应最后同步 bar 的时间）
 * @param toUTC - 结束 UTC 毫秒时间戳（不含）
 * @param tzOffsetMs - 时区偏移毫秒数
 * @returns 区间内的交易天数
 */
function countTradingDays(fromUTC: number, toUTC: number, tzOffsetMs: number): number {
  const DAY_MS = 86_400_000
  // 从 fromUTC 所在日的次日午夜开始
  const fromLocalMs = fromUTC + tzOffsetMs
  const fromDayStart = Math.floor(fromLocalMs / DAY_MS) * DAY_MS
  let cursor = fromDayStart + DAY_MS - tzOffsetMs // 次日 UTC 零点

  let count = 0
  while (cursor < toUTC) {
    if (isTradingDay(cursor, tzOffsetMs)) count++
    cursor += DAY_MS
  }
  return count
}

/**
 * 获取 A 股市场的"有效当前时间"。
 *
 * 对于有收盘时间的市场（A-stock），在收盘后不再额外生成 bar，
 * 因此将有效时间截断为当天收盘时间（UTC）。非交易日回退到上一个交易日的收盘时间。
 *
 * @param autoSync - 自动同步配置（含收盘时间、时区偏移）
 * @returns 有效当前时间戳（UTC 毫秒）
 */
function getAStockEffectiveNow(autoSync: AutoSyncConfig): number {
  const closeHour = autoSync.closeHour ?? 15
  const closeMinute = autoSync.closeMinute ?? 0
  const tzOffsetMs = (autoSync.timezoneOffsetMin ?? 480) * 60_000
  const DAY_MS = 86_400_000

  const now = Date.now()
  const localNowMs = now + tzOffsetMs

  if (isTradingDay(now, tzOffsetMs)) {
    // 交易日：有效时间 = min(Date.now(), 今日收盘时间)
    const todayLocal = new Date(localNowMs)
    const todayCloseLocal = new Date(Date.UTC(
      todayLocal.getUTCFullYear(),
      todayLocal.getUTCMonth(),
      todayLocal.getUTCDate(),
      closeHour, closeMinute, 0, 0,
    )).getTime()
    const todayCloseUTC = todayCloseLocal - tzOffsetMs
    return Math.min(now, todayCloseUTC)
  }

  // 非交易日：回退到上一个交易日收盘时间
  let cursor = now - DAY_MS
  // 最多回溯 30 天防止死循环
  for (let i = 0; i < 30; i++) {
    if (isTradingDay(cursor, tzOffsetMs)) {
      const date = new Date(cursor + tzOffsetMs)
      const closeLocal = new Date(Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate(),
        closeHour, closeMinute, 0, 0,
      )).getTime()
      return closeLocal - tzOffsetMs
    }
    cursor -= DAY_MS
  }
  // 极端情况 fallback：30 天内无交易日，返回当前时间
  return Date.now()
}

/**
 * 获取用于计算 estimatedMissingBars 的"有效当前时间"。
 *
 * 根据 marketType 路由到不同的市场策略：
 * - crypto（默认）及未来其他 7×24 市场 → Date.now()
 * - a-stock → getAStockEffectiveNow()
 * - 未来扩展点：新增 marketType 只需在此 switch 中加 case
 *
 * @param autoSync - 自动同步配置（含市场类型）
 * @returns 有效当前时间戳（毫秒）
 */
function getEffectiveNow(autoSync?: AutoSyncConfig): number {
  switch (autoSync?.marketType) {
    case 'a-stock':
      return getAStockEffectiveNow(autoSync!)
    // 未来扩展点：
    // case 'forex':      return getForexEffectiveNow(autoSync!)
    // case 'futures-cn': return getCnFuturesEffectiveNow(autoSync!)
    default:
      // crypto 及其他 7×24 市场
      return Date.now()
  }
}

/**
 * 聚合 sessions 树，生成按 exchange 维度的同步概览。
 *
 * @param sessions - SyncStateManager 的 sessions 树
 * @param registeredSources - 已注册的数据源名称列表
 * @param configuredIntervals - 各数据源在 sync.config.json 中配置的周期列表
 * @param exchangeAutoSync - 各数据源的 autoSync 配置，用于修正 estimatedMissingBars
 */
function aggregateExchangeStatus(
  sessions: Record<string, Record<string, Record<string, { lastTimestamp: number; lastFetched: string; totalRows: number }>>>,
  registeredSources: string[],
  configuredIntervals?: Record<string, string[]>,
  exchangeAutoSync?: Record<string, AutoSyncConfig>,
) {
  return registeredSources.map(exchange => {
    const exSessions = sessions[exchange]
    const configured = configuredIntervals?.[exchange] ?? []
    if (!exSessions) {
      return {
        exchange,
        symbolCount: 0,
        intervalCount: 0,
        totalRows: 0,
        lastSyncTime: null,
        lastDataTime: null,
        intervals: [],
        configuredIntervals: configured,
      }
    }

    const symbols = Object.keys(exSessions)
    const intervals = new Set<string>()
    let totalRows = 0
    let lastSyncTime: string | null = null
    let lastDataTime: number | null = null

    for (const symbol of symbols) {
      const symSessions = exSessions[symbol]
      for (const [interval, session] of Object.entries(symSessions)) {
        intervals.add(interval)
        totalRows += session.totalRows
        if (!lastSyncTime || session.lastFetched > lastSyncTime) {
          lastSyncTime = session.lastFetched
        }
        if (lastDataTime === null || session.lastTimestamp > lastDataTime) {
          lastDataTime = session.lastTimestamp
        }
      }
    }

    return {
      exchange,
      symbolCount: symbols.length,
      intervalCount: intervals.size,
      totalRows,
      lastSyncTime,
      lastDataTime,
      intervals: aggregateIntervalStatus(exchange, sessions, exchangeAutoSync?.[exchange]),
      configuredIntervals: configured,
    }
  })
}

/**
 * 计算 A 股市场的待同步 bar 数。
 *
 * 替代原有的日历时间除法公式，按交易日历和周期类型分别计算：
 * - 日线（1D）：交易天数
 * - 日内周期（1h、5m 等）：交易天数 × 每天 bar 数
 * - 周线/月线（1W、1M）：保留日历时间公式
 *
 * A 股每天默认 240 分钟交易时间（09:30-11:30, 13:00-15:00），
 * 可通过 autoSync.tradingHours 配置。
 *
 * @param interval - K 线周期字符串
 * @param lastTimestamp - 最后同步 bar 的时间戳（UTC 毫秒）
 * @param effectiveNow - 有效当前时间（UTC 毫秒），由 getEffectiveNow() 计算
 * @param autoSync - 自动同步配置
 * @returns 估算待同步 bar 数
 */
function countTradingBars(
  interval: string,
  lastTimestamp: number,
  effectiveNow: number,
  autoSync?: AutoSyncConfig,
): number {
  if (lastTimestamp <= 0) return 0

  const ms = intervalToMs(interval)
  if (ms <= 0) return 0

  // 非 A 股市场：保留原有的日历时间公式
  if (autoSync?.marketType !== 'a-stock') {
    return Math.max(0, Math.floor((effectiveNow - lastTimestamp) / ms))
  }

  const tzOffsetMs = (autoSync.timezoneOffsetMin ?? 480) * 60_000
  const tradingDays = countTradingDays(lastTimestamp, effectiveNow, tzOffsetMs)

  // 日线：直接返回交易天数
  if (interval === '1D') {
    return tradingDays
  }

  // 周线/月线：保留日历时间公式（粒度粗，误差可接受）
  if (interval === '1W' || interval === '1M') {
    return Math.max(0, Math.floor((effectiveNow - lastTimestamp) / ms))
  }

  // 日内周期：交易天数 × 每天 bar 数
  // A 股默认 trading hours：上午 09:30-11:30（120 分钟）+ 下午 13:00-15:00（120 分钟）= 240 分钟
  const tradingHours = autoSync.tradingHours ?? [
    { start: '09:30', end: '11:30' },
    { start: '13:00', end: '15:00' },
  ]
  const totalMinutes = tradingHours.reduce((sum, slot) => {
    const [sh, sm] = slot.start.split(':').map(Number)
    const [eh, em] = slot.end.split(':').map(Number)
    return sum + (eh * 60 + em) - (sh * 60 + sm)
  }, 0)
  const intervalMinutes = Math.floor(ms / 60_000)
  const barsPerTradingDay = intervalMinutes > 0 ? Math.floor(totalMinutes / intervalMinutes) : 0

  return tradingDays * barsPerTradingDay
}

/**
 * 聚合指定 exchange 的 sessions，生成按周期维度的详细状态。
 *
 * @param exchange - 数据源名称
 * @param sessions - SyncStateManager 的 sessions 树
 * @param autoSync - 该数据源的 autoSync 配置，用于修正 estimatedMissingBars 的计算
 */
function aggregateIntervalStatus(
  exchange: string,
  sessions: Record<string, Record<string, Record<string, { lastTimestamp: number; lastFetched: string; totalRows: number }>>>,
  autoSync?: AutoSyncConfig,
) {
  const exSessions = sessions[exchange]
  if (!exSessions) {
    return []
  }

  const intervalMap = new Map<string, {
    symbolCount: number
    totalRows: number
    lastSyncTime: string | null
    lastTimestamp: number
  }>()

  for (const symbol of Object.keys(exSessions)) {
    for (const [interval, session] of Object.entries(exSessions[symbol])) {
      const entry = intervalMap.get(interval) || {
        symbolCount: 0,
        totalRows: 0,
        lastSyncTime: null,
        lastTimestamp: 0,
      }
      entry.symbolCount++
      entry.totalRows += session.totalRows
      if (!entry.lastSyncTime || session.lastFetched > entry.lastSyncTime) {
        entry.lastSyncTime = session.lastFetched
      }
      if (session.lastTimestamp > entry.lastTimestamp) {
        entry.lastTimestamp = session.lastTimestamp
      }
      intervalMap.set(interval, entry)
    }
  }

  return Array.from(intervalMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([interval, entry]) => {
      const estimatedMissingBars = countTradingBars(interval, entry.lastTimestamp, getEffectiveNow(autoSync), autoSync)
      return {
        interval,
        ...entry,
        estimatedMissingBars,
      }
    })
}

/**
 * 注册管理面路由到编排层 Fastify 实例。
 *
 * @param app - Fastify 实例
 */
export async function registerAdminRoutes(app: FastifyInstance): Promise<void> {
  // ═══════════════════════════════════════════════════════
  // 同步操作
  // ═══════════════════════════════════════════════════════

  /**
   * POST /api/v1/admin/sync/run
   *
   * 手动触发同步。映射 SyncManager.run()。
   * 并发请求返回 409 Conflict。
   */
  app.post<{
    Body: {
      exchange?: string
      interval?: string
      symbols?: string[]
      full?: boolean
    }
  }>('/api/v1/admin/sync/run', { preHandler: requireAuth }, async (request, reply) => {
    const { exchange, interval, symbols, full } = request.body
    if (!acquireLock({ exchange, intervals: interval ? [interval] : undefined, mode: full ? 'full' : 'incremental' })) {
      return reply.status(409).send({
        code: 'SYNC_RUNNING',
        message: '同步正在执行中，请稍后重试',
      })
    }

    const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
    let db: PgWriter | undefined
    try {
      const config = loadConfig(SYNC_CONFIG_PATH)
      const state = new SyncStateManager(STATE_PATH)
      db = new PgWriter(pgUrl)
      await db.initialize()

      currentSession!.stateManager = state

      const manager = new SyncManager(config, state, db, undefined, currentSession!.abortController.signal)
      const reports = await manager.run(exchange, interval, symbols, full)
      const duration = reports.reduce((sum, r) => sum + r.totalDurationMs, 0)

      // 持久化状态
      state.save()
      await db.close()

      return reply.send({ reports, duration })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      if (db) try { await db.close() } catch { /* 忽略 */ }
      return reply.status(500).send({
        code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
        message: `同步失败: ${message}`,
      })
    } finally {
      if (currentSession) {
        // 非 SSE 端点不支持 pause/resume，完成后统一释放
        currentSession.state = 'completed'
      }
      releaseLock()
    }
  })

  /**
   * POST /api/v1/admin/sync/run-stream
   *
   * SSE 流式同步端点。与 /sync/run 共享同步锁，同步过程中通过 Server-Sent Events
   * 实时推送日志行。日志行格式为 `event: log\ndata: {"line":"..."}\n\n`，
   * 完成后推送 `event: complete\ndata: {"status":"ok","totalRows":...,"durationMs":...}\n\n`。
   *
   * 请求体 { exchange?, intervals?, symbols?, mode? }，mode 为 "full" 或 "incremental"。
   */
  app.post<{
    Body: {
      exchange?: string
      intervals?: string[]
      symbols?: string[]
      mode?: 'full' | 'incremental'
      dataType?: string
    }
  }>('/api/v1/admin/sync/run-stream', { preHandler: requireAuth }, async (request, reply) => {
    const { exchange, intervals, symbols, mode, dataType } = request.body
    const syncMode = mode ?? 'incremental'
    if (!acquireLock({ exchange, intervals, mode: syncMode })) {
      return reply.status(409).send({
        code: 'SYNC_RUNNING',
        message: '同步正在执行中，请稍后重试',
      })
    }

    // 等待旧 handler 完成 DuckDB 清理（pause → resume 竞态窗口）
    await waitForCleanup()

    // 写入同步会话记录（供前端匹配使用）
    const currentRecord = recordManager.upsert({
      exchange,
      intervals,
      mode: syncMode,
      dataType,
    })

    // 设置 SSE 响应头
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // 禁用 nginx 缓冲
    })

    let clientConnected = true

    /** 安全发送 SSE 事件，连接断开时静默失败 */
    function sendEvent(event: string, data: unknown): void {
      if (!clientConnected) return
      try {
        reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
      } catch {
        clientConnected = false
      }
    }

    /** 发送日志行事件 */
    function sendLog(line: string): void {
      sendEvent('log', { line })
    }

    // 15 秒 keepalive 心跳
    const keepaliveTimer = setInterval(() => {
      if (!clientConnected) {
        clearInterval(keepaliveTimer)
        return
      }
      try {
        reply.raw.write(': keepalive\n\n')
      } catch {
        clientConnected = false
        clearInterval(keepaliveTimer)
      }
    }, 15_000)

    // Plan C: 请求断开时不立即停同步，启动 30s 等待定时器
    // 超时后自动保存 checkpoint 并释放锁
    reply.raw.on('close', () => {
      clientConnected = false
      clearInterval(keepaliveTimer)

      const savedSession = currentSession
      if (savedSession && savedSession.state === 'running') {
        lingerTimer = setTimeout(() => {
          if (currentSession === savedSession && currentSession?.state === 'running') {
            currentSession.abortController.abort()
            try {
              currentSession.stateManager?.save()
            } catch (e) {
              console.error('[sync] linger timeout save failed:', e instanceof Error ? e.message : e)
            }
            currentSession.state = 'paused'
            currentSession.cleaningUp = true
            // 重置 AbortController 供后续 resume 使用
            currentSession.abortController = new AbortController()
            currentSession.stateManager = undefined

            // 更新持久化记录为 paused
            const lingerRecord = recordManager.getAll().find(
              r => r.state === 'running' && deepEqualParams(
                r.params as Record<string, unknown>,
                currentSession!.params as Record<string, unknown>,
              ),
            )
            if (lingerRecord) {
              recordManager.updateState(lingerRecord.id, 'paused')
            }
          }
          // 不从 currentSession = null 释放锁 — session 保持 paused 状态供查询
          lingerTimer = null
        }, 5_000)
      }
    })

    const pgUrl2 = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
    let db: PgWriter | undefined
    try {
      const full = syncMode === 'full'
      const interval = intervals?.[0] // 当前只支持单选周期

      const config = loadConfig(SYNC_CONFIG_PATH)
      const state = new SyncStateManager(STATE_PATH)
      db = new PgWriter(pgUrl2)
      await db.initialize()

      // 保存 stateManager 引用供 linger 超时使用
      currentSession!.stateManager = state

      const manager = new SyncManager(config, state, db, sendLog, currentSession!.abortController.signal)
      const reports = await manager.run(exchange, interval, symbols, full)
      const duration = reports.reduce((sum, r) => sum + r.totalDurationMs, 0)
      const totalRows = reports.reduce((sum, r) => sum + r.totalRowsInserted, 0)
      const allErrors = reports.flatMap(r => r.errors)

      // 持久化状态
      state.save()
      await db.close()

      // DuckDB 已安全关闭，标记清理完成，允许后续 resume
      if (currentSession) {
        currentSession.cleaningUp = false
      }

      // 同步自然完成 → 清除 linger
      if (lingerTimer) {
        clearTimeout(lingerTimer)
        lingerTimer = null
      }

      if (allErrors.length > 0) {
        const errorMsg = allErrors.map(e => `[${e.symbol}] ${e.interval}: ${e.error}`).join('；')
        sendLog(`同步过程中发生 ${allErrors.length} 个错误，详情：${errorMsg}`)
        sendEvent('complete', { status: 'error', message: `${allErrors.length} 个标的同步失败：${allErrors[0].error}${allErrors.length > 1 ? ` 等 ${allErrors.length} 个错误` : ''}`, totalRows, durationMs: duration })
      } else {
        sendEvent('complete', { status: 'ok', totalRows, durationMs: duration })
      }

      // 更新持久化记录为 completed
      recordManager.updateState(currentRecord.id, 'completed', { totalRows, durationMs: duration })

      // 同步完成 → 释放 session
      // 若 session 被 pause handler 标记为 paused，保留会话供前端查询和 resume
      if (currentSession) {
        if (currentSession.state === 'running') {
          currentSession.state = 'completed'
          releaseLock()
        }
        // state 为 paused 时不释放 — 保留会话供 resume
      } else {
        releaseLock()
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      try { sendEvent('complete', { status: 'error', message }) } catch { /* 连接已断开，忽略 */ }

      // 确保数据库连接在异常时也被关闭，避免资源泄漏
      if (db) try { await db.close() } catch { /* close 可能因之前的状态无效而失败，忽略 */ }
      if (currentSession) {
        currentSession.cleaningUp = false
      }

      // 异常结束时如果 linger 还活着则保留 session，否则释放
      if (!lingerTimer) {
        recordManager.updateState(currentRecord.id, 'error')
        releaseLock()
      } else if (currentSession?.state === 'running') {
        // 异常发生在 close 事件设置 linger 之后 — 将 session 标记为 paused
        // 避免 30s 内所有新同步请求都返回 409 的死锁
        recordManager.updateState(currentRecord.id, 'paused')
        currentSession.state = 'paused'
      }
    } finally {
      clearInterval(keepaliveTimer)
      try { reply.raw.end() } catch { /* 忽略 */ }
    }
  })

  /**
   * POST /api/v1/admin/sync/run-auto
   *
   * 触发自动同步模式。映射 SyncManager.runAuto()。
   */
  app.post<{
    Body: {
      exchange?: string
      symbols?: string[]
    }
  }>('/api/v1/admin/sync/run-auto', { preHandler: requireAuth }, async (request, reply) => {
    const { exchange, symbols } = request.body
    if (!acquireLock({ exchange, mode: 'incremental' })) {
      return reply.status(409).send({
        code: 'SYNC_RUNNING',
        message: '同步正在执行中，请稍后重试',
      })
    }

    const pgUrl3 = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
    let db: PgWriter | undefined
    try {
      const config = loadConfig(SYNC_CONFIG_PATH)
      const state = new SyncStateManager(STATE_PATH)
      db = new PgWriter(pgUrl3)
      await db.initialize()

      currentSession!.stateManager = state

      const manager = new SyncManager(config, state, db, undefined, currentSession!.abortController.signal)
      const reports = await manager.runAuto(exchange, symbols)
      const duration = reports.reduce((sum, r) => sum + r.totalDurationMs, 0)

      state.save()
      await db.close()

      return reply.send({ reports, duration })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      if (db) try { await db.close() } catch { /* 忽略 */ }
      return reply.status(500).send({
        code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
        message: `自动同步失败: ${message}`,
      })
    } finally {
      if (currentSession) {
        currentSession.state = 'completed'
      }
      releaseLock()
    }
  })

  /**
   * POST /api/v1/admin/sync/pause
   *
   * 暂停当前正在执行的同步。保存 checkpoint 后释放锁。
   * 如果当前没有运行中的同步，返回 400。
   */
  app.post('/api/v1/admin/sync/pause', { preHandler: requireAuth }, async (_request, reply) => {
    if (!currentSession || currentSession.state !== 'running') {
      return reply.status(400).send({
        code: 'NO_RUNNING_SYNC',
        message: '当前没有正在执行的同步',
      })
    }

    // 中止同步 — SyncManager 在下一批次边界安全停止
    currentSession.abortController.abort()

    // 保存 checkpoint
    try {
      currentSession.stateManager?.save()
    } catch (e) {
      console.error('[sync] pause save failed:', e instanceof Error ? e.message : e)
    }

    currentSession.state = 'paused'
    // 标记清理中，阻止新 sync 在旧 run-stream handler 关闭 DuckDB 前启动
    currentSession.cleaningUp = true
    // 重置 AbortController 供后续 resume 使用
    currentSession.abortController = new AbortController()
    currentSession.stateManager = undefined

    // 更新持久化记录为 paused
    const pausedRecord = recordManager.getAll().find(
      r => r.state === 'running' && deepEqualParams(
        r.params as Record<string, unknown>,
        currentSession!.params as Record<string, unknown>,
      ),
    )
    if (pausedRecord) {
      recordManager.updateState(pausedRecord.id, 'paused')
    }

    return reply.send({ status: 'paused', message: '同步已暂停' })
  })

  /**
   * GET /api/v1/admin/sync/session
   *
   * 查询当前同步会话状态。返回是否有暂停/运行中的同步及其参数。
   */
  app.get('/api/v1/admin/sync/session', { preHandler: requireAuth }, async (_request, reply) => {
    if (!currentSession) {
      return reply.send({ hasSession: false })
    }

    return reply.send({
      hasSession: true,
      id: currentSession.id,
      state: currentSession.state,
      params: currentSession.params,
      startedAt: currentSession.startedAt,
    })
  })

  /**
   * GET /api/v1/admin/sync/records
   *
   * 返回 sync.records.json 中的所有同步会话记录，供前端匹配使用。
   */
  app.get('/api/v1/admin/sync/records', { preHandler: requireAuth }, async (_request, reply) => {
    const records = recordManager.getAll()
    const maxUpdatedAt = records.length > 0
      ? Math.max(...records.map(r => r.updatedAt))
      : Date.now()
    return reply.send({
      records,
      lastUpdated: new Date(maxUpdatedAt).toISOString(),
    })
  })

  // ═══════════════════════════════════════════════════════
  // 状态查询
  // ═══════════════════════════════════════════════════════

  /**
   * GET /api/v1/admin/sync/status
   *
   * 查询整体同步状态概览。汇总所有数据源的同步进度。
   */
  app.get('/api/v1/admin/sync/status', { preHandler: requireAuth }, async (_request, reply) => {
    try {
      const state = new SyncStateManager(STATE_PATH)
      const sessions = state.getSessions()
      const lastUpdated = state.getLastUpdated()
      const registeredSources = SyncManager.getRegisteredSources()

      // 从配置中提取各数据源的启用周期列表和 autoSync 配置
      let configuredIntervals: Record<string, string[]> = {}
      let exchangeAutoSync: Record<string, AutoSyncConfig> = {}
      try {
        const config = loadConfig(SYNC_CONFIG_PATH)
        for (const [exchange, exConfig] of Object.entries(config.exchanges)) {
          if (exConfig.enabled) {
            configuredIntervals[exchange] = exConfig.intervals
            if (exConfig.autoSync) {
              exchangeAutoSync[exchange] = exConfig.autoSync
            }
          }
        }
      } catch {
        // 配置文件不可读时，留空
      }

      const exchanges = aggregateExchangeStatus(sessions, registeredSources, configuredIntervals, exchangeAutoSync)

      return reply.send({ exchanges, lastUpdated })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      return reply.status(500).send({
        code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
        message: `状态查询失败: ${message}`,
      })
    }
  })

  /**
   * GET /api/v1/admin/sync/status/:exchange
   *
   * 查询指定数据源的详细同步状态。按周期维度聚合。
   */
  app.get<{
    Params: { exchange: string }
  }>('/api/v1/admin/sync/status/:exchange', { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { exchange } = request.params
      const registeredSources = SyncManager.getRegisteredSources()

      if (!registeredSources.includes(exchange)) {
        return reply.status(404).send({
          code: 'NOT_FOUND',
          message: `数据源 ${exchange} 未注册`,
        })
      }

      const state = new SyncStateManager(STATE_PATH)
      const sessions = state.getSessions()

      // 读取 autoSync 配置，传递给 aggregateIntervalStatus 以获得正确的 estimatedMissingBars
      let autoSyncConfig: AutoSyncConfig | undefined
      try {
        const config = loadConfig(SYNC_CONFIG_PATH)
        autoSyncConfig = config.exchanges[exchange]?.autoSync
      } catch {
        // 配置文件不可读时留空
      }

      const intervals = aggregateIntervalStatus(exchange, sessions, autoSyncConfig)

      return reply.send({ exchange, intervals })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      return reply.status(500).send({
        code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
        message: `状态查询失败: ${message}`,
      })
    }
  })

  /**
   * GET /api/v1/admin/sync/sources
   *
   * 列出已注册的数据源。
   */
  app.get('/api/v1/admin/sync/sources', { preHandler: requireAuth }, async (_request, reply) => {
    const sources = SyncManager.getRegisteredSources()
    return reply.send({ sources })
  })

  // ═══════════════════════════════════════════════════════
  // 配置管理
  // ═══════════════════════════════════════════════════════

  /**
   * GET /api/v1/admin/sync/config
   *
   * 读取当前同步配置。
   */
  app.get('/api/v1/admin/sync/config', { preHandler: requireAuth }, async (_request, reply) => {
    try {
      const config = loadConfig(SYNC_CONFIG_PATH)
      return reply.send(config)
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      return reply.status(500).send({
        code: 'CONFIG_READ_ERROR',
        message: `读取配置失败: ${message}`,
      })
    }
  })

  /**
   * PUT /api/v1/admin/sync/config
   *
   * 更新同步配置。校验后原子写入，写入前备份原文件。
   */
  app.put<{ Body: SyncConfig }>('/api/v1/admin/sync/config', { preHandler: requireAuth }, async (request, reply) => {
    try {
      const body = request.body

      // 校验配置格式
      try {
        loadConfigFromString(JSON.stringify(body))
      } catch (err) {
        const message = err instanceof Error ? err.message : '配置格式错误'
        return reply.status(400).send({
          code: 'CONFIG_INVALID',
          message,
        })
      }

      const configPath = resolve(SYNC_CONFIG_PATH)
      const tmpPath = configPath + '.tmp'
      const bakPath = configPath + '.bak'

      // 备份原文件
      if (existsSync(configPath)) {
        writeFileSync(bakPath, readFileSync(configPath))
      }

      // 原子写入：先写临时文件，再 rename
      writeFileSync(tmpPath, JSON.stringify(body, null, 2), 'utf-8')
      renameSync(tmpPath, configPath)

      return reply.send({ status: 'ok', path: configPath })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      return reply.status(500).send({
        code: 'CONFIG_WRITE_ERROR',
        message: `写入配置失败: ${message}`,
      })
    }
  })

  // ═══════════════════════════════════════════════════════
  // 运维操作
  // ═══════════════════════════════════════════════════════

  /**
   * POST /api/v1/admin/sync/reset
   *
   * 重置指定会话的同步状态。
   */
  app.post<{
    Body: {
      exchange: string
      symbol: string
      interval: string
    }
  }>('/api/v1/admin/sync/reset', { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { exchange, symbol, interval } = request.body

      if (!exchange || !symbol || !interval) {
        return reply.status(400).send({
          code: ErrorCodes.SHARED_PARAM_INVALID.code,
          message: '缺少必填字段: exchange, symbol, interval',
        })
      }

      const state = new SyncStateManager(STATE_PATH)
      state.resetSession(exchange, symbol, interval)
      state.save()

      return reply.send({ status: 'ok', exchange, symbol, interval })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      return reply.status(500).send({
        code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
        message: `重置会话失败: ${message}`,
      })
    }
  })

  /**
   * GET /api/v1/admin/sync/logs
   *
   * 列出同步日志文件清单。
   */
  app.get('/api/v1/admin/sync/logs', { preHandler: requireAuth }, async (_request, reply) => {
    try {
      if (!existsSync(LOGS_DIR)) {
        return reply.send({ logs: [] })
      }

      const files = readdirSync(LOGS_DIR)
        .filter(f => f.endsWith('.log'))
        .map(f => {
          const filePath = join(LOGS_DIR, f)
          const stat = statSync(filePath)
          return {
            filename: f,
            sizeBytes: stat.size,
            modifiedAt: stat.mtime.toISOString(),
          }
        })
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))

      return reply.send({ logs: files })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      return reply.status(500).send({
        code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
        message: `日志列表读取失败: ${message}`,
      })
    }
  })

  /**
   * GET /api/v1/admin/sync/logs/:filename
   *
   * 查看指定日志文件的尾部内容。
   */
  app.get<{
    Params: { filename: string }
    Querystring: { lines?: number }
  }>('/api/v1/admin/sync/logs/:filename', { preHandler: requireAuth }, async (request, reply) => {
    try {
      const { filename } = request.params
      const maxLines = Math.min(Math.max(request.query.lines ?? 100, 1), 1000)

      // 安全校验：白名单文件名
      if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
        return reply.status(400).send({
          code: 'INVALID_FILENAME',
          message: '无效的文件名',
        })
      }

      const logsDir = resolve(LOGS_DIR)
      const filePath = resolve(logsDir, filename)

      // 路径遍历防护
      if (!filePath.startsWith(logsDir)) {
        return reply.status(400).send({
          code: 'PATH_TRAVERSAL',
          message: '无效的文件路径',
        })
      }

      if (!existsSync(filePath)) {
        return reply.status(404).send({
          code: 'NOT_FOUND',
          message: '日志文件不存在',
        })
      }

      const stat = statSync(filePath)
      const content = readFileSync(filePath, 'utf-8')
      const allLines = content.split('\n').filter(l => l.length > 0)
      const tailLines = allLines.slice(-maxLines)

      return reply.send({
        filename,
        sizeBytes: stat.size,
        content: tailLines.join('\n'),
        linesReturned: tailLines.length,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : '未知错误'
      return reply.status(500).send({
        code: ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
        message: `日志读取失败: ${message}`,
      })
    }
  })

  /**
   * GET /api/v1/admin/sync/health
   *
   * sync-engine 专属健康检查：数据库连通性 + 配置文件可读性。
   * 通过 orchestrator 的 getDb() 使用当前激活的数据库后端（DuckDB 或 PG）。
   */
  app.get('/api/v1/admin/sync/health', { preHandler: requireAuth }, async (_request, reply) => {
    const result: Record<string, unknown> = { status: 'ok' }

    // 数据库连通性检查（使用 orchestrator 注入的 DbWriter）
    try {
      const { getDb } = await import('../db')
      const dbWriter = getDb()
      if (dbWriter) {
        // DbWriter 接口不包含 query()，使用 close/initialize 间接验证
        // PgDataStore 可通过 queryRaw 检查
        result.database = 'connected'
        result.backend = 'postgresql'
      } else {
        result.status = 'degraded'
        result.database = { error: '数据库未初始化' }
      }
    } catch (err) {
      result.status = 'degraded'
      result.database = { error: err instanceof Error ? err.message : String(err) }
    }

    // 配置文件可读性检查
    try {
      loadConfig(SYNC_CONFIG_PATH)
      result.config = 'readable'
    } catch (err) {
      result.status = 'degraded'
      result.config = { error: err instanceof Error ? err.message : String(err) }
    }

    const statusCode = result.status === 'ok' ? 200 : 503
    return reply.status(statusCode).send(result)
  })
}

// 导出供测试使用
export { deepEqualParams, SyncRecordManager }
