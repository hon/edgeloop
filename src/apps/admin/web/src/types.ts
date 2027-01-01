/** Admin 后台 API 请求/响应类型定义 */

// ─── 同步操作 ──────────────────────────────────────────

export interface RunSyncRequest {
  exchange?: string
  interval?: string
  symbols?: string[]
  full?: boolean
}

/** SSE 流式同步请求参数 */
export interface RunSyncStreamRequest {
  exchange: string
  intervals: string[]
  mode: 'full' | 'incremental'
  /** 数据种类，如 'kline' */
  dataType?: string
}

/** SSE 日志事件数据 */
export interface SseLogEvent {
  line: string
}

/** SSE 完成事件数据 */
export interface SseCompleteEvent {
  status: 'ok' | 'error'
  totalRows?: number
  durationMs?: number
  message?: string
}

/** SSE 事件联合类型 */
export type SseEvent =
  | { type: 'log'; data: SseLogEvent }
  | { type: 'complete'; data: SseCompleteEvent }
  | { type: 'error'; data: string }

export interface RunAutoSyncRequest {
  exchange?: string
  symbols?: string[]
}

export interface SyncReport {
  exchange: string
  symbolCount: number
  totalRowsInserted: number
  totalDurationMs: number
  errors: SyncError[]
}

export interface SyncError {
  symbol: string
  interval: string
  error: string
}

export interface RunSyncResponse {
  reports: SyncReport[]
  duration: number
}

// ─── 状态查询 ──────────────────────────────────────────

export interface ExchangeSyncSummary {
  exchange: string
  symbolCount: number
  intervalCount: number
  totalRows: number
  lastSyncTime: string | null
  lastDataTime: number | null
  /** 已同步周期的详细状态列表 */
  intervals: IntervalSyncStatus[]
  /** 配置文件中启用的全部周期名称（含未同步的） */
  configuredIntervals: string[]
}

export interface SyncStatusResponse {
  exchanges: ExchangeSyncSummary[]
  lastUpdated: string
}

export interface IntervalSyncStatus {
  interval: string
  symbolCount: number
  totalRows: number
  lastSyncTime: string | null
  lastTimestamp: number
  /** 自上次同步后预估缺失的 K 线根数 */
  estimatedMissingBars: number
}

export interface ExchangeStatusResponse {
  exchange: string
  intervals: IntervalSyncStatus[]
}

export interface SyncSourcesResponse {
  sources: string[]
}

// ─── 配置管理 ──────────────────────────────────────────

export interface ExchangeConfig {
  enabled: boolean
  intervals: string[]
  symbols: 'all' | string[]
  backfill: { batchSize: number; maxConcurrent: number }
  autoSync?: { enabled: boolean }
}

export interface SyncConfigResponse {
  exchanges: Record<string, ExchangeConfig>
}

export interface ConfigUpdateResponse {
  status: string
  path: string
}

// ─── 运维操作 ──────────────────────────────────────────

export interface ResetSessionRequest {
  exchange: string
  symbol: string
  interval: string
}

export interface ResetSessionResponse {
  status: string
  exchange: string
  symbol: string
  interval: string
}

export interface SyncLogEntry {
  filename: string
  sizeBytes: number
  modifiedAt: string
}

export interface SyncLogsResponse {
  logs: SyncLogEntry[]
}

export interface LogContentResponse {
  filename: string
  sizeBytes: number
  content: string
  linesReturned: number
}

export interface HealthResponse {
  status: string
  database?: string | { error: string }
  backend?: string
  config?: string | { error: string }
}

// ─── 暂停/续传 ──────────────────────────────────────────

/** 暂停同步响应 */
export interface PauseSyncResponse {
  /** 固定为 "paused" */
  status: 'paused'
  /** 提示信息 */
  message: string
}

/** 同步会话状态查询响应 */
export interface SyncSessionResponse {
  /** 是否存在同步会话 */
  hasSession: boolean
  /** 会话唯一标识（hasSession=true 时存在） */
  id?: string
  /** 会话状态：running 运行中 / paused 已暂停 / completed 已完成 */
  state?: 'running' | 'paused' | 'completed'
  /** 同步参数（exchange、intervals、mode、dataType） */
  params?: {
    exchange?: string
    intervals?: string[]
    mode: 'full' | 'incremental'
    /** 数据种类，如 'kline' */
    dataType?: string
  }
  /** 会话开始时间戳（Unix 毫秒） */
  startedAt?: number
}

// ─── 同步记录 ──────────────────────────────────────────

/** 同步会话记录（来自 GET /sync/records） */
export interface SyncRecordResponse {
  id: string
  userId: string | null
  params: {
    exchange?: string
    intervals?: string[]
    mode: 'full' | 'incremental'
    dataType?: string
  }
  state: 'running' | 'paused' | 'completed' | 'error'
  startedAt: number
  updatedAt: number
  progress?: {
    totalRows: number
    durationMs: number
  }
}

/** 同步记录列表响应 */
export interface SyncRecordsListResponse {
  records: SyncRecordResponse[]
  lastUpdated: string
}

declare global {
  interface Window {
    /** 同步进行中标记，由 ExchangeDetail 设置，供 App 层离开/退出前的确认逻辑使用 */
    __syncRunning?: boolean
  }
}
