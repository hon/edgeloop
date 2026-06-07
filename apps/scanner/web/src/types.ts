/** 规则元数据（来自 GET /api/rules） */
export interface RuleMeta {
  id: string
  name: string
  description: string
}

/** 匹配的标的 */
export interface MatchedSymbol {
  symbol: string
  name: string
  interval: string
  evidence: Record<string, string>
}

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
