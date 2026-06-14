import { ErrorCodes, AppError } from '@hon/trading-agents/errors'

/**
 * Scanner 请求参数（Orchestrator 统一接口）。
 * symbols 为空时表示全量扫描。
 */
export interface ScanRequestBody {
  /** 数据源 ID */
  source: string
  /** 标的列表；为空时全量扫描 */
  symbols?: string[]
  /** K 线周期，默认 '1D' */
  interval?: string
  /** 起始时间戳 (Unix ms)，默认 90 天前 */
  from?: number
  /** 截止时间戳 (Unix ms)，默认当前 */
  to?: number
  /** 规则列表 */
  rules: { type: string; params: Record<string, unknown> }[]
}

/** Scanner MatchedSymbol 响应结构 */
export interface MatchedSymbol {
  symbol: string
  name: string
  interval: string
  evidence: Record<string, string>
  meta?: Record<string, unknown>
}

/** Scanner 扫描响应 */
export interface ScanResponse {
  matched: MatchedSymbol[]
}

/** SSE 进度事件 */
export interface ScanProgress {
  scanned: number
  total: number
  matched: number
  percent: number
}

/** SSE 事件回调 */
export interface SSEEventCallbacks {
  onProgress?(progress: ScanProgress): void
  onMatched?(symbol: MatchedSymbol): void
  onComplete?(matchedCount: number): void
  onError?(error: Error): void
}

/** Scanner 基础 URL，默认 localhost:3000 */
const SCANNER_URL = process.env.SCANNER_URL || 'http://localhost:3000'

/**
 * 将 Scanner HTTP 非 2xx 响应转换为 AppError。
 *
 * @param response - fetch Response
 * @param context - 错误上下文描述
 * @throws AppError ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE
 */
async function assertOk(response: Response, context: string): Promise<void> {
  if (!response.ok) {
    const body = await response.text().catch(() => '无法读取响应体')
    throw new AppError(
      ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code,
      `${context}: HTTP ${response.status} — ${body}`,
    )
  }
}

/**
 * Scanner HTTP Client。
 *
 * 通过 HTTP Client 调用现有 Scanner 服务的 HTTP API。
 * Scanner 提供三类接口：指定标的扫描、全量扫描、全量 SSE 流式扫描。
 */
export const scannerClient = {
  /**
   * 执行指定标的扫描。
   * 映射到 Scanner POST /scan（symbols 必须非空）。
   *
   * @param body - 扫描参数
   * @returns 扫描结果
   * @throws AppError 当 Scanner 不可用时抛出
   */
  async scan(body: Required<Pick<ScanRequestBody, 'symbols'>> & ScanRequestBody): Promise<ScanResponse> {
    const response = await fetch(`${SCANNER_URL}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: body.source,
        symbols: body.symbols,
        interval: body.interval ?? '1D',
        from: body.from ?? Date.now() - 90 * 86_400_000,
        to: body.to ?? Date.now(),
        rules: body.rules,
      }),
    })

    await assertOk(response, 'Scanner POST /scan 失败')
    return response.json() as Promise<ScanResponse>
  },

  /**
   * 执行全量扫描（自动发现 Scanner 的所有可用标的）。
   * 映射到 Scanner POST /api/scan-all。
   *
   * @param body - 扫描参数（symbols 被忽略，由 Scanner 自动发现）
   * @returns 扫描结果
   * @throws AppError 当 Scanner 不可用时抛出
   */
  async scanAll(body: ScanRequestBody): Promise<ScanResponse> {
    const response = await fetch(`${SCANNER_URL}/api/scan-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: body.source,
        interval: body.interval ?? '1D',
        from: body.from ?? Date.now() - 90 * 86_400_000,
        to: body.to ?? Date.now(),
        rules: body.rules,
      }),
    })

    await assertOk(response, 'Scanner POST /api/scan-all 失败')
    return response.json() as Promise<ScanResponse>
  },

  /**
   * 执行全量 SSE 流式扫描。
   * 映射到 Scanner POST /api/scan-all/stream。
   *
   * 通过回调方式消费 SSE 事件，调用方负责监听回调。
   *
   * @param body - 扫描参数
   * @param callbacks - SSE 事件回调
   * @throws AppError 当 Scanner 不可用时抛出
   */
  async scanAllStream(body: ScanRequestBody, callbacks: SSEEventCallbacks): Promise<void> {
    const response = await fetch(`${SCANNER_URL}/api/scan-all/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: body.source,
        interval: body.interval ?? '1D',
        from: body.from ?? Date.now() - 90 * 86_400_000,
        to: body.to ?? Date.now(),
        rules: body.rules,
      }),
    })

    await assertOk(response, 'Scanner POST /api/scan-all/stream 失败')

    const reader = response.body?.getReader()
    if (!reader) {
      throw new AppError(ErrorCodes.ORCHESTRATOR_DOWNSTREAM_UNAVAILABLE.code, 'Scanner 流响应体为空')
    }

    const decoder = new TextDecoder()
    let buffer = ''

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        let eventType = ''
        for (const line of lines) {
          if (line.startsWith('event: ')) {
            eventType = line.slice(7).trim()
          } else if (line.startsWith('data: ')) {
            const data = line.slice(6)
            try {
              const parsed = JSON.parse(data)
              switch (eventType) {
                case 'progress':
                  callbacks.onProgress?.(parsed as ScanProgress)
                  break
                case 'matched':
                  callbacks.onMatched?.(parsed as MatchedSymbol)
                  break
                case 'complete':
                  callbacks.onComplete?.((parsed as { matched: number }).matched)
                  break
                case 'error':
                  callbacks.onError?.(new Error((parsed as { message: string }).message))
                  break
              }
            } catch {
              // 忽略无法解析的 SSE 行
            }
          }
        }
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Scanner SSE 流读取失败')
      callbacks.onError?.(error)
    } finally {
      reader.releaseLock()
    }
  },

  /**
   * 执行带指定 symbols 的同步扫描，将结果包装为 SSE 事件。
   *
   * 当 Orchestrator 收到带 symbols 的流式扫描请求时使用：
   * Scanner 没有"手动指定 symbols + SSE 流式"的独立路由，
   * 此方法通过同步扫描后自行包装 SSE 事件实现。
   *
   * @param body - 扫描参数（symbols 必须非空）
   * @param callbacks - SSE 事件回调
   */
  async scanWithSymbolsStream(
    body: Required<Pick<ScanRequestBody, 'symbols'>> & ScanRequestBody,
    callbacks: SSEEventCallbacks,
  ): Promise<void> {
    try {
      const total = body.symbols.length
      const response = await this.scan(body)
      callbacks.onProgress?.({
        scanned: total,
        total,
        matched: response.matched.length,
        percent: 100,
      })
      for (const matched of response.matched) {
        callbacks.onMatched?.(matched)
      }
      callbacks.onComplete?.(response.matched.length)
    } catch (err) {
      const error = err instanceof Error ? err : new Error('扫描失败')
      callbacks.onError?.(error)
    }
  },
}
