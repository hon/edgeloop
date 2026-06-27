import type { RuleMeta, MatchedSymbol, RetryOptions } from '@hon/edgeloop/shared-ui'

export type { RuleMeta, MatchedSymbol, RetryOptions }

/** 扫描响应 */
export interface ScanResponse {
  matched: MatchedSymbol[]
}

/** SSE 进度事件 */
export interface ScanProgressEvent {
  scanned: number
  total: number
  matched: number
  percent: number
}

/** SSE 完成事件 */
export interface ScanCompleteEvent {
  matched: number
}

/** SSE 错误事件 */
export interface ScanErrorEvent {
  message: string
}
