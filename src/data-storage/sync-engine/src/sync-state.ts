import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

/** 单个交换会话的同步进度 */
export interface SyncSession {
  /** 最后同步的数据时间戳（Unix 毫秒） */
  lastTimestamp: number
  /** 最后同步时间的 ISO 字符串 */
  lastFetched: string
  /** 该会话累计写入的数据行数 */
  totalRows: number
}

/** 持久化的同步状态文件结构 */
export interface SyncState {
  /** 状态文件版本，当前为 1 */
  version: 1
  /** 状态最后更新时间 */
  lastUpdated: string
  /** 按 exchange -> symbol -> interval 组织的会话状态 */
  sessions: Record<string, Record<string, Record<string, SyncSession>>>
}

/**
 * 同步状态管理器，追踪每个 (exchange, symbol, interval) 组合的同步进度。
 * 状态以 JSON 文件持久化到磁盘。
 */
export class SyncStateManager {
  private state: SyncState

  /**
   * @param path - 状态文件的存储路径
   */
  constructor(private path: string) {
    this.state = this.load()
  }

  /**
   * 获取某个 (exchange, symbol, interval) 的最后同步时间戳。
   *
   * @param exchange - 交易所名称
   * @param symbol - 交易对
   * @param interval - K 线周期
   * @returns 最后同步时间戳（Unix 毫秒），未同步过返回 0
   */
  getLastTimestamp(exchange: string, symbol: string, interval: string): number {
    return this.state.sessions[exchange]?.[symbol]?.[interval]?.lastTimestamp ?? 0
  }

  /**
   * 更新某个会话的同步进度。
   *
   * @param exchange - 交易所名称
   * @param symbol - 交易对
   * @param interval - K 线周期
   * @param lastTimestamp - 本次同步到的最后数据时间戳
   * @param rowsAdded - 本次新增的行数
   */
  updateSession(
    exchange: string,
    symbol: string,
    interval: string,
    lastTimestamp: number,
    rowsAdded: number,
  ): void {
    if (!this.state.sessions[exchange]) this.state.sessions[exchange] = {}
    if (!this.state.sessions[exchange][symbol]) this.state.sessions[exchange][symbol] = {}
    const session = this.state.sessions[exchange][symbol][interval] ?? {
      lastTimestamp: 0,
      lastFetched: '',
      totalRows: 0,
    }
    session.lastTimestamp = lastTimestamp
    session.lastFetched = new Date().toISOString()
    session.totalRows += rowsAdded
    this.state.sessions[exchange][symbol][interval] = session
    this.state.lastUpdated = new Date().toISOString()
  }

  /** 将当前状态保存到文件 */
  save(): void {
    const dir = dirname(this.path)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    writeFileSync(this.path, JSON.stringify(this.state, null, 2), 'utf-8')
  }

  /**
   * 获取持久化的同步状态文件结构。
   * 供 orchestrator 等外部消费者进行状态聚合。
   *
   * @returns 按 exchange -> symbol -> interval 组织的会话状态树
   */
  getSessions(): Record<string, Record<string, Record<string, SyncSession>>> {
    return this.state.sessions
  }

  /**
   * 获取状态最后更新时间。
   *
   * @returns ISO 8601 格式的时间字符串
   */
  getLastUpdated(): string {
    return this.state.lastUpdated
  }

  private load(): SyncState {
    if (!existsSync(this.path)) {
      return { version: 1, lastUpdated: new Date().toISOString(), sessions: {} }
    }
    const state: SyncState = JSON.parse(readFileSync(this.path, 'utf-8'))
    // 迁移：将旧格式的小写周期 key（'1d', '1w'）转为项目规范的大写格式（'1D', '1W'）。
    // 项目规范（AGENTS.md）：日线以上大写，日线以下小写。
    // 旧版 pytdx adapter 曾用小写 '1d' 写状态文件，导致 hasCompletedIntervals 等
    // 使用大写 '1D' 查询时永远找不到对应记录。
    this.#normalizeIntervalKeys(state)
    return state
  }

  /** 将 state 中的周期 key 规范化为项目标准格式 */
  #normalizeIntervalKeys(state: SyncState): void {
    // 旧格式 → 新格式 映射（仅需转换大小写不一致的周期）
    const NORMALIZE_MAP: Record<string, string> = {
      '1d': '1D',
      '1w': '1W',
    }
    for (const exchange of Object.keys(state.sessions)) {
      for (const symbol of Object.keys(state.sessions[exchange])) {
        const symSessions = state.sessions[exchange][symbol]
        for (const inv of Object.keys(symSessions)) {
          const normalized = NORMALIZE_MAP[inv]
          if (normalized && normalized !== inv) {
            symSessions[normalized] = symSessions[inv]
            delete symSessions[inv]
          }
        }
      }
    }
  }

  /**
   * 获取某交易所下某周期所有标的中最早的 lastTimestamp。
   * 用于 runAuto 判断该周期是否整体需要同步。
   *
   * @param exchange - 交易所名称
   * @param interval - K 线周期
   * @returns 最早的时间戳，无任何记录时返回 undefined
   */
  getEarliestIntervalSync(exchange: string, interval: string): number | undefined {
    const exSessions = this.state.sessions[exchange]
    if (!exSessions) return undefined

    let earliest: number | undefined
    for (const symbol of Object.keys(exSessions)) {
      const lastTs = exSessions[symbol]?.[interval]?.lastTimestamp
      if (lastTs !== undefined) {
        if (earliest === undefined || lastTs < earliest) {
          earliest = lastTs
        }
      }
    }
    return earliest
  }

  /**
   * 检查某个标的的所有指定周期是否都已同步完成且未到期。
   *
   * 一个 interval 被视为"已完成"的条件：
   * 1. 存在 lastTimestamp > 0（至少同步过数据）
   * 2. lastTimestamp + 一个周期 > 当前时间（下一根 K 线还未到时间，无需刷新）
   *
   * 如果某个 interval 已到期（如日线 2 天前同步的），视为未完成，需要重新同步。
   *
   * @param exchange - 交易所名称
   * @param symbol - 标的 ID
   * @param intervals - 需要确认的 K 线周期列表
   * @returns 所有周期都已同步且未到期时返回 true
   */
  hasCompletedIntervals(exchange: string, symbol: string, intervals: string[]): boolean {
    const exSessions = this.state.sessions[exchange]?.[symbol]
    if (!exSessions) return false
    return intervals.every(inv => {
      const lastTs = exSessions[inv]?.lastTimestamp ?? 0
      if (lastTs <= 0) return false
      // 将周期字符串转为毫秒（如 '1h' → 3600000）
      const m = inv.match(/^(\d+)([smhdwMDW])$/)
      if (!m) return false
      const num = parseInt(m[1], 10)
      let intervalMs: number
      switch (m[2]) {
        case 's': intervalMs = num * 1000; break
        case 'm': intervalMs = num * 60_000; break
        case 'h': intervalMs = num * 3_600_000; break
        case 'd': case 'D': intervalMs = num * 86_400_000; break
        case 'w': case 'W': intervalMs = num * 604_800_000; break
        case 'M': intervalMs = num * 2_592_000_000; break
        default: return false
      }
      return lastTs + intervalMs > Date.now()
    })
  }

  /**
   * 重置某个会话（用于重新回填）。
   *
   * 删除对应 interval 的会话记录后，若上级容器为空则递归清理，
   * 避免长期运行产生空嵌套对象。
   *
   * @param exchange - 交易所名称
   * @param symbol - 交易对
   * @param interval - K 线周期
   */
  resetSession(exchange: string, symbol: string, interval: string): void {
    if (this.state.sessions[exchange]?.[symbol]?.[interval]) {
      delete this.state.sessions[exchange][symbol][interval]
    }
    // 清理空嵌套对象（仅当父级存在时）
    const symSessions = this.state.sessions[exchange]?.[symbol]
    if (symSessions && Object.keys(symSessions).length === 0) {
      delete this.state.sessions[exchange][symbol]
    }
    const exSessions = this.state.sessions[exchange]
    if (exSessions && Object.keys(exSessions).length === 0) {
      delete this.state.sessions[exchange]
    }
  }
}
