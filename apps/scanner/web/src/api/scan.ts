import type { RuleMeta, ScanResponse, ScanProgressEvent, ScanCompleteEvent, ScanErrorEvent } from '../types'
import type { MatchedSymbol } from '../types'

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

async function handleFetch<T>(url: string, options?: RequestInit): Promise<T> {
  try {
    const res = await fetch(url, options)
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(extractErrorMessage(text) || `请求失败: ${res.status}`)
    }
    return res.json()
  } catch (e) {
    if (e instanceof TypeError) throw new Error('网络错误')
    throw e
  }
}

/** 获取规则列表 */
export async function fetchRules(): Promise<RuleMeta[]> {
  return handleFetch<RuleMeta[]>(`${API_BASE}/rules`)
}

/** 执行全市场扫描 */
export async function scanAll(options: {
  source: string
  ruleType: string
}): Promise<ScanResponse> {
  return handleFetch<ScanResponse>(`${API_BASE}/scan-all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: options.source,
      rules: [{ type: options.ruleType, params: {} }],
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
  options: { source: string; ruleType: string },
  callbacks: StreamCallbacks,
): Promise<void> {
  const { onProgress, onMatched, onComplete, onError } = callbacks

  try {
    const res = await fetch(`${API_BASE}/scan-all/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: options.source,
        rules: [{ type: options.ruleType, params: {} }],
      }),
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      onError?.(extractErrorMessage(text) || `请求失败: ${res.status}`)
      return
    }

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
