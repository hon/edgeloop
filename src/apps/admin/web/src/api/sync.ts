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
  RunSyncStreamRequest,
  SseEvent,
  PauseSyncResponse,
  SyncSessionResponse,
  SyncRecordsListResponse,
} from '../types'
import { authHeaders, clearToken as doClearToken } from '../auth/token'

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
 * 处理 API 响应中的认证错误（401），触发登出。
 */
function handleAuthError(res: Response): void {
  if (res.status === 401) {
    doClearToken()
    window.location.hash = '#/login'
  }
  if (res.status === 403) {
    // 权限不足，不登出但提示用户
    // 后续可改为显示 toast 通知，当前简单 alert
  }
}

/**
 * 通用 fetch 封装，自动处理 JSON 解析和错误，携带认证头。
 */
async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...init?.headers },
    ...init,
  })

  if (!res.ok) {
    handleAuthError(res)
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

/** 暂停正在执行的同步，后端保存 checkpoint 后停止 */
export function pauseSync(): Promise<PauseSyncResponse> {
  return apiFetch<PauseSyncResponse>(`${API_BASE}/sync/pause`, {
    method: 'POST',
    body: JSON.stringify({}),
  })
}

/**
 * 查询当前同步会话状态。
 *
 * 用于页面挂载时检测是否有暂停中的同步需要续传。
 * @returns 包含会话是否存在、状态、参数等信息的响应
 */
export function fetchSyncSession(): Promise<SyncSessionResponse> {
  return apiFetch<SyncSessionResponse>(`${API_BASE}/sync/session`)
}

/**
 * 获取所有同步会话记录。
 *
 * 用于页面挂载时拉取 records 供前端本地匹配使用。
 * @returns 包含 records 数组和 lastUpdated 时间戳的响应
 */
export function fetchSyncRecords(): Promise<SyncRecordsListResponse> {
  return apiFetch<SyncRecordsListResponse>(`${API_BASE}/sync/records`)
}

// ─── SSE 流式同步 ────────────────────────────────────────

/**
 * 通过 SSE 流式触发同步，返回异步生成器逐条产生日志和完成事件。
 *
 * 使用 `fetch` + `ReadableStream` 消费 SSE，不依赖 `EventSource`，
 * 以便通过 POST 传递请求参数（EventSource 只支持 GET）。
 *
 * @param body - 同步请求参数（exchange、intervals、mode）
 * @param signal - 可选 AbortSignal，用于取消请求
 * @yields SseEvent — `log` 或 `complete` 事件
 */
export async function* runSyncStream(body: RunSyncStreamRequest, signal?: AbortSignal): AsyncGenerator<SseEvent> {
  const response = await fetch(`${API_BASE}/sync/run-stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
    signal,
  })

  if (!response.ok) {
    handleAuthError(response)
    const msg = await extractErrorMessage(response)
    yield { type: 'error', data: msg }
    return
  }

  const reader = response.body?.getReader()
  if (!reader) {
    yield { type: 'error', data: '响应体不可读' }
    return
  }

  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })

      // 按 SSE 双换行分割事件块
      const blocks = buffer.split('\n\n')
      buffer = blocks.pop() ?? '' // 最后一个可能不完整，留在 buffer 中

      for (const block of blocks) {
        const event = parseSseBlock(block.trim())
        if (event) yield event
      }
    }

    // 处理 buffer 中剩余的内容
    if (buffer.trim()) {
      const event = parseSseBlock(buffer.trim())
      if (event) yield event
    }
  } finally {
    reader.releaseLock()
  }
}

/**
 * 解析单块 SSE 文本（event + data），返回结构化事件。
 */
function parseSseBlock(block: string): SseEvent | null {
  const lines = block.split('\n')
  let eventType = ''
  let dataStr = ''

  for (const line of lines) {
    if (line.startsWith('event: ')) {
      eventType = line.slice(7).trim()
    } else if (line.startsWith('data: ')) {
      dataStr = line.slice(6).trim()
    }
    // 忽略注释行（: keepalive）和其他行
  }

  if (!eventType || !dataStr) return null

  try {
    const data = JSON.parse(dataStr)

    if (eventType === 'log') {
      return { type: 'log', data: { line: data.line } }
    }

    if (eventType === 'complete') {
      if (typeof data.status !== 'string') return null
      return { type: 'complete', data: data as { status: 'ok' | 'error'; totalRows?: number; durationMs?: number; message?: string } }
    }
  } catch {
    // JSON 解析失败，忽略
  }

  return null
}
