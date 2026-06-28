import type { RuleMeta, ScanResponse, ScanProgressEvent, ScanCompleteEvent, MatchedSymbol, RetryOptions } from '../types'

const API_BASE = '/api'

/**
 * 尝试将错误响应体解析为 JSON 并提取可读的消息字段，
 * 避免原始 JSON 字符串直接暴露给用户。
 */
function extractErrorMessage(text: string): string {
  try {
    const parsed = JSON.parse(text)
    return parsed.error ?? parsed.message ?? text
  } catch {
    return text
  }
}

/**
 * 延迟指定毫秒数后 resolve。
 *
 * @param ms - 等待的毫秒数
 * @returns 延迟结束后的 Promise
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 判断错误是否可重试：TypeError 视为网络错误可重试，
 * 携带 status 属性且为 5xx 的可重试，其余不可重试。
 *
 * @param error - 待判断的错误对象
 * @returns 是否可重试
 */
export function isRetryable(error: Error): boolean {
  if (error instanceof TypeError) return true
  const status = (error as any).status
  return typeof status === 'number' && status >= 500 && status < 600
}

/**
 * 自动重试包装器：对可重试错误进行指数退避重试。
 *
 * @param fn - 要执行的异步函数
 * @param options - 重试配置
 * @returns 函数执行成功时的返回值
 * @throws 当所有重试耗尽或遇到不可重试错误时抛出
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2
  const baseDelay = options?.baseDelay ?? 1000

  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      if (attempt < maxRetries && isRetryable(error as Error)) {
        const delay = baseDelay * Math.pow(2, attempt)
        await sleep(delay)
      } else {
        throw error
      }
    }
  }
}

/**
 * 带自动重试的 fetch 封装。
 * 可重试错误（网络错误、5xx）自动重试，4xx 直接抛出。
 */
async function handleFetch<T>(
  url: string,
  options?: RequestInit,
  retryOptions?: RetryOptions,
): Promise<T> {
  return withRetry(async () => {
    const res = await fetch(url, options)
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      const err = new Error(extractErrorMessage(text) || `请求失败: ${res.status}`)
      ;(err as any).status = res.status
      throw err
    }
    return res.json() as Promise<T>
  }, retryOptions)
}

/** 获取规则列表 */
export async function fetchRules(): Promise<RuleMeta[]> {
  return handleFetch<RuleMeta[]>(`${API_BASE}/rules`)
}

/** 执行全市场扫描 */
export async function scanAll(options: {
  source: string
  ruleTypes: string[]
  ruleParams?: Record<string, Record<string, unknown>>
}): Promise<ScanResponse> {
  return handleFetch<ScanResponse>(`${API_BASE}/scan-all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: options.source,
      rules: options.ruleTypes.map(t => ({ type: t, params: options.ruleParams?.[t] ?? {} })),
    }),
  })
}

/** SSE 流回调接口 */
export interface StreamCallbacks {
  onProgress?: (progress: ScanProgressEvent) => void
  onMatched?: (symbol: MatchedSymbol) => void
  onComplete?: (result: ScanCompleteEvent) => void
  onError?: (error: string) => void
}

/**
 * 使用 SSE 流式执行扫描，通过回调实时获取进度和匹配结果。
 *
 * @param options - 扫描参数
 * @param callbacks - 事件回调
 */
export async function scanAllStream(
  options: { source: string; ruleTypes: string[]; ruleParams: Record<string, Record<string, unknown>>; interval?: string; from?: number; to?: number },
  callbacks: StreamCallbacks,
): Promise<void> {
  const { onProgress, onMatched, onComplete, onError } = callbacks

  try {
    const res = await withRetry(async () => {
      const body: Record<string, unknown> = {
        source: options.source,
        interval: options.interval ?? '1D',
        rules: options.ruleTypes.map(t => ({ type: t, params: options.ruleParams[t] ?? {} })),
      }
      if (options.from != null) body.from = options.from
      if (options.to != null) body.to = options.to
      const r = await fetch(`${API_BASE}/scan-all/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        const text = await r.text().catch(() => '')
        const err = new Error(extractErrorMessage(text) || `请求失败: ${r.status}`)
        ;(err as any).status = r.status
        throw err
      }
      return r
    })

    if (!res.body) {
      onError?.('浏览器不支持流式响应')
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let currentEvent = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })

      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        if (line.startsWith('event: ')) {
          currentEvent = line.slice(7).trim()
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6)

          try {
            const parsed = JSON.parse(data)

            switch (currentEvent) {
              case 'progress':
                onProgress?.(parsed as ScanProgressEvent)
                break
              case 'matched':
                onMatched?.(parsed as MatchedSymbol)
                break
              case 'complete':
                onComplete?.(parsed as ScanCompleteEvent)
                break
              case 'error':
                onError?.(parsed.message ?? JSON.stringify(parsed))
                break
            }
          } catch {
            // 跳过格式错误的事件
          }
        }
        if (line === '') {
          currentEvent = ''
        }
      }
    }
  } catch (e) {
    const message = e instanceof TypeError ? '网络错误' : (e instanceof Error ? e.message : '扫描失败')
    onError?.(message)
  }
}
