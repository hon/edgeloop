import type {
  RunSyncRequest,
  RunAutoSyncRequest,
  RunSyncResponse,
  SyncStatusResponse,
  ExchangeStatusResponse,
  SyncSourcesResponse,
  SyncConfigResponse,
  ConfigUpdateResponse,
  ResetSessionRequest,
  ResetSessionResponse,
  SyncLogsResponse,
  LogContentResponse,
  HealthResponse,
} from '../types'

const API_BASE = '/api/v1/admin'

/**
 * 提取错误响应中的可读消息。
 */
async function extractErrorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json()
    return body.message ?? body.error ?? `HTTP ${res.status}`
  } catch {
    return `HTTP ${res.status}`
  }
}

/**
 * 通用 fetch 封装，自动处理 JSON 解析和错误。
 */
async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })

  if (!res.ok) {
    const msg = await extractErrorMessage(res)
    throw Object.assign(new Error(msg), { status: res.status })
  }

  return res.json() as Promise<T>
}

// ─── 同步操作 ──────────────────────────────────────────

/** 手动触发同步 */
export function runSync(body: RunSyncRequest): Promise<RunSyncResponse> {
  return apiFetch<RunSyncResponse>(`${API_BASE}/sync/run`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/** 触发自动同步 */
export function runAutoSync(body?: RunAutoSyncRequest): Promise<RunSyncResponse> {
  return apiFetch<RunSyncResponse>(`${API_BASE}/sync/run-auto`, {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
  })
}

// ─── 状态查询 ──────────────────────────────────────────

/** 查询整体同步状态 */
export function fetchSyncStatus(): Promise<SyncStatusResponse> {
  return apiFetch<SyncStatusResponse>(`${API_BASE}/sync/status`)
}

/** 查询单交易所详细状态 */
export function fetchExchangeStatus(exchange: string): Promise<ExchangeStatusResponse> {
  return apiFetch<ExchangeStatusResponse>(`${API_BASE}/sync/status/${encodeURIComponent(exchange)}`)
}

/** 获取已注册数据源列表 */
export function fetchSyncSources(): Promise<SyncSourcesResponse> {
  return apiFetch<SyncSourcesResponse>(`${API_BASE}/sync/sources`)
}

// ─── 配置管理 ──────────────────────────────────────────

/** 读取同步配置 */
export function fetchSyncConfig(): Promise<SyncConfigResponse> {
  return apiFetch<SyncConfigResponse>(`${API_BASE}/sync/config`)
}

/** 更新同步配置 */
export function updateSyncConfig(body: unknown): Promise<ConfigUpdateResponse> {
  return apiFetch<ConfigUpdateResponse>(`${API_BASE}/sync/config`, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
}

// ─── 运维操作 ──────────────────────────────────────────

/** 重置同步会话 */
export function resetSyncSession(body: ResetSessionRequest): Promise<ResetSessionResponse> {
  return apiFetch<ResetSessionResponse>(`${API_BASE}/sync/reset`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/** 获取日志文件列表 */
export function fetchSyncLogs(): Promise<SyncLogsResponse> {
  return apiFetch<SyncLogsResponse>(`${API_BASE}/sync/logs`)
}

/** 查看日志内容 */
export function fetchLogContent(filename: string, lines = 100): Promise<LogContentResponse> {
  return apiFetch<LogContentResponse>(
    `${API_BASE}/sync/logs/${encodeURIComponent(filename)}?lines=${lines}`,
  )
}

/** 健康检查 */
export function fetchSyncHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>(`${API_BASE}/sync/health`)
}
