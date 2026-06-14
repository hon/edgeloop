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
  duckdb?: string | { error: string }
  config?: string | { error: string }
}

// ─── 暂停/续传 ──────────────────────────────────────────

export interface PauseSyncResponse {
  status: 'paused'
  message: string
}

export interface SyncSessionResponse {
  hasSession: boolean
  id?: string
  state?: 'running' | 'paused' | 'completed'
  params?: {
    exchange?: string
    intervals?: string[]
    mode: 'full' | 'incremental'
  }
  startedAt?: number
}
