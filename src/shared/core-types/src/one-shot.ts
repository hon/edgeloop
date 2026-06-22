/**
 * One-shot 扫描请求/响应类型。
 *
 * Scanner 和 Strategy Runner 共享此类型契约。
 * 类型定义在 shared 层，避免 apps → strategy-signal 跨层依赖。
 */

/** 一次性扫描请求——供 Scanner / 回测使用 */
export interface OneShotRequest {
  /** 使用的规则 ID 列表（如 ['rsi-oversold', 'hhhl-uptrend']） */
  ruleIds: string[]
  /** 扫描的标的列表 */
  symbols: string[]
  /** K 线周期 */
  interval: string
  /** 时间范围起 (Unix ms) */
  from: number
  /** 时间范围止 (Unix ms) */
  to: number
  /** 规则参数，key 为 ruleId */
  params?: Record<string, Record<string, unknown>>
}

/** 一次性扫描结果 */
export interface OneShotResult {
  /** 匹配的标的详情 */
  matched: OneShotMatchedSymbol[]
  /** 扫描耗时 (ms) */
  durationMs: number
}

/** 一次性扫描中匹配的单个标的 */
export interface OneShotMatchedSymbol {
  /** 交易对 */
  symbol: string
  /** 每条规则的信号评估详情 */
  signals: SignalAssessment[]
}

/** 信号评估详情 */
export interface SignalAssessment {
  /** 规则 ID */
  ruleId: string
  /** 规则名称 */
  ruleName: string
  /** 评估结论 */
  verdict: 'LONG' | 'SHORT' | 'NEUTRAL' | 'CLOSE'
  /** 置信度 0~1 */
  confidence: number
  /** 证据描述 */
  evidence: string
  /** 参数快照 */
  params: Record<string, unknown>
  /** 评估时间戳 (Unix ms) */
  evaluatedAt: number
}
