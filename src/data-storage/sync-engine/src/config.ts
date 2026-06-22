import { readFileSync, existsSync } from 'node:fs'

/** 自动同步配置 */
export interface AutoSyncConfig {
  /** 是否启用自动同步 */
  enabled: boolean
  /** 各周期的最小同步间隔（ms），不设置使用全局行为 */
  minIntervalMs?: Record<string, number>
  /** 市场类型，影响资格判断逻辑 */
  marketType?: 'crypto' | 'a-stock'
  /** 时区名称（仅 a-stock） */
  timezone?: string
  /** 收盘小时（本地时间，仅 a-stock） */
  closeHour?: number
  /** 收盘分钟（本地时间，仅 a-stock） */
  closeMinute?: number
  /** 交易时段列表（仅非 7×24 市场）。不配置时 A 股默认 09:30-11:30, 13:00-15:00 */
  tradingHours?: Array<{ start: string; end: string }>
  /** 时区偏移分钟数（默认 480 = Asia/Shanghai UTC+8） */
  timezoneOffsetMin?: number
}

/** 请求弹性配置 */
export interface RequestConfig {
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries?: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
  /** 每分钟最大请求数。不配置则不限制 */
  rateLimitPerMin?: number
}

/** 标的过滤规则（同 TickFlow types.ts 中的 SymbolFilter） */
export interface SymbolFilter {
  codePrefixes?: string[]
  excludeNamePatterns?: string[]
  /** 排除上市不足 N 天的标的 */
  minListedDays?: number
}

export interface ExchangeConfig {
  enabled: boolean
  intervals: string[]
  symbols: 'all' | string[]
  /** 标的过滤规则（可选，不配置则同步全部） */
  symbolFilter?: SymbolFilter
  backfill: {
    batchSize: number
    maxConcurrent: number
    /** 每批查询返回的 K 线根数（可选）。不配置则自动推算 */
    countPerBatch?: number
    /** 复权类型：none / forward / backward（可选，仅 A 股） */
    adjust?: string
  }
  incremental?: {
    intervalMinutes: number
  }
  /** 请求弹性配置（可选）。不配置则使用默认值（maxRetries=3, 不限速） */
  request?: RequestConfig
  /** 自动同步配置（可选） */
  autoSync?: AutoSyncConfig
}

export interface SyncConfig {
  exchanges: Record<string, ExchangeConfig>
}

/**
 * 从 JSON 文件加载同步配置。
 * @param path - 配置文件路径
 * @returns 解析后的同步配置
 * @throws 文件不存在或格式错误时抛出
 */
export function loadConfig(path: string): SyncConfig {
  if (!existsSync(path)) {
    throw new Error(`配置文件不存在: ${path}`)
  }
  const raw = readFileSync(path, 'utf-8')
  const parsed = JSON.parse(raw)
  return validateConfig(parsed)
}

/**
 * 从 JSON 字符串加载配置（供测试用）。
 * @param json - JSON 字符串
 * @returns 解析后的同步配置
 * @throws 格式错误时抛出
 */
export function loadConfigFromString(json: string): SyncConfig {
  return validateConfig(JSON.parse(json))
}

function validateConfig(raw: unknown): SyncConfig {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('配置必须是对象')
  }
  const { exchanges } = raw as Record<string, unknown>
  if (!exchanges || typeof exchanges !== 'object') {
    throw new Error('配置缺少 exchanges')
  }
  for (const [key, val] of Object.entries(exchanges as Record<string, unknown>)) {
    const ex = val as Record<string, unknown>
    if (!ex.intervals || !Array.isArray(ex.intervals)) {
      throw new Error(`${key} 缺少 intervals`)
    }
    if (!ex.symbols) {
      throw new Error(`${key} 缺少 symbols`)
    }
    if (!ex.backfill || typeof ex.backfill !== 'object') {
      throw new Error(`${key} 缺少 backfill`)
    }
  }
  return raw as SyncConfig
}
