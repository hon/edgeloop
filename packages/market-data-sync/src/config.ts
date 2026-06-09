import { readFileSync, existsSync } from 'node:fs'

export interface ExchangeConfig {
  enabled: boolean
  intervals: string[]
  symbols: 'all' | string[]
  backfill: {
    batchSize: number
    maxConcurrent: number
  }
  incremental?: {
    intervalMinutes: number
  }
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
