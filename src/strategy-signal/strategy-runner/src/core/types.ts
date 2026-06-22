import type { Candle } from '@hon/edgeloop-types'

// ── 策略契约 ──

export interface Strategy {
  id: string
  name: string
  description: string
  requiredSymbols: 'single' | 'multi'
  subscriptions: EventSubscription[]
  onEvent(event: StrategyEvent, context: StrategyContext): void | Instruction | Instruction[]
  onActivate?(): Promise<void>
  onPause?(): Promise<void>
  onResume?(): Promise<void>
  onStop?(): Promise<void>
}

// ── 事件系统 ──

export type StrategyEventType = 'candle' | 'signal' | 'order_update' | 'position_update' | 'timer' | 'custom'

export interface EventSubscription {
  type: StrategyEventType
  interval?: string
  historyDepth?: number
}

/**
 * Runner 推送的事件联合类型。
 *
 * Phase 2.1：仅 candle 和 timer。
 * Phase 3+：signal, order_update, position_update, custom 类型将在此处追加。
 */
export type StrategyEvent = CandleEvent | TimerEvent

export interface CandleEvent {
  type: 'candle'
  symbol: string
  interval: string
  candle: Candle
  history: Candle[]
}

export interface TimerEvent {
  type: 'timer'
  interval: string
  tick: number
}

// ── 运行输出 ──

export interface StrategyOutput {
  signals: SignalAssessment[]
  instructions: Instruction[]
  diagnostics: DiagnosticEntry[]
  metadata: OutputMetadata
}

export interface SignalAssessment {
  ruleId: string
  ruleName: string
  verdict: 'LONG' | 'SHORT' | 'NEUTRAL' | 'CLOSE'
  confidence: number
  evidence: string
  params: Record<string, unknown>
  evaluatedAt: number
}

export interface Instruction {
  type: 'BUY' | 'SELL' | 'CLOSE' | 'CANCEL'
  symbol: string
  qty?: number
  price?: number
  reason: string
  urgency: 'immediate' | 'normal' | 'passive'
  idempotencyKey: string
}

export interface DiagnosticEntry {
  level: 'info' | 'warn' | 'error'
  code: string
  message: string
  timestamp: number
}

export interface OutputMetadata {
  strategyId: string
  triggerEvent: StrategyEventType
  symbol: string
  evaluationDurationMs: number
  timestamp: number
  traceId: string
  sequence: number
}

// ── 策略状态 ──

export type StrategyStatus = 'registered' | 'active' | 'paused' | 'stopped' | 'error'

export interface StrategyErrorPolicy {
  maxConsecutiveErrors: number
  minRecoveryIntervalMs: number
}

// ── Runner Context ──

export interface StrategyContext {
  symbol: string
  strategyId: string
  getState<T = unknown>(): T | undefined
  setState<T = unknown>(state: T): void
  getSharedData<T = unknown>(key: string): T | undefined
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult
  evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): RuleJudgement | null
}

export interface IndicatorResult {
  indicatorId: string
  values: number[]
  latest: number
}

export interface RuleJudgement {
  ruleId: string
  verdict: 'LONG' | 'SHORT' | 'NEUTRAL' | 'CLOSE'
  confidence: number
  evidence: string
  params: Record<string, unknown>
  timestamp: number
}

// ── One-shot API ──

export interface OneShotRequest {
  ruleIds: string[]
  symbols: string[]
  interval: string
  from: number
  to: number
  params?: Record<string, Record<string, unknown>>
}

export interface OneShotResult {
  matched: OneShotMatchedSymbol[]
  durationMs: number
}

export interface OneShotMatchedSymbol {
  symbol: string
  signals: SignalAssessment[]
}
