import type { Candle } from '@hon/edgeloop-types'

// ── 策略契约 ──

/**
 * 策略定义——Strategy Runner 管理的最小契约。
 *
 * 策略只需声明身份、订阅、事件处理逻辑和生命周期钩子。
 * Runner 不关心策略内部如何评估信号、如何产指令。
 *
 * @example
 * ```ts
 * const strategy: Strategy = {
 *   id: 'mean-revert',
 *   name: '均值回归',
 *   description: 'RSI < 30 买入',
 *   requiredSymbols: 'single',
 *   subscriptions: [{ type: 'candle', historyDepth: 50 }],
 *   onEvent(event, ctx) { ... },
 * }
 * ```
 */
export interface Strategy {
  /** 策略唯一 ID */
  id: string
  /** 策略显示名称 */
  name: string
  /** 策略描述 */
  description: string
  /** 标的数量要求。未满足时 Runner 拒绝激活 */
  requiredSymbols: 'single' | 'multi'
  /** 事件订阅声明（不含 symbols——标的由应用层注入） */
  subscriptions: EventSubscription[]
  /**
   * 统一事件入口。
   * 返回 undefined 表示无动作，返回 Instruction 或 Instruction[] 表示策略建议。
   */
  onEvent(event: StrategyEvent, context: StrategyContext): void | Instruction | Instruction[]
  /** 策略激活时调用（registered → active） */
  onActivate?(): Promise<void>
  /** 策略暂停时调用（active → paused） */
  onPause?(): Promise<void>
  /** 策略恢复时调用（paused → active） */
  onResume?(): Promise<void>
  /** 策略停止时调用（任意 → stopped） */
  onStop?(): Promise<void>
}

// ── 事件系统 ──

/**
 * Runner 事件类型。
 *
 * Phase 2.1：仅 candle 和 timer。
 * Phase 3+：signal, order_update, position_update, custom。
 */
export type StrategyEventType = 'candle' | 'signal' | 'order_update' | 'position_update' | 'timer' | 'custom'

/** 事件订阅声明 */
export interface EventSubscription {
  /** 事件类型 */
  type: StrategyEventType
  /** 可选：K 线周期过滤（如 '5m', '1h'） */
  interval?: string
  /** 可选：candle 事件附带的历史 K 线深度（默认 50） */
  historyDepth?: number
}

/**
 * Runner 推送的事件联合类型。
 *
 * Phase 2.1：仅 CandleEvent 和 TimerEvent。
 * Phase 3+：SignalEvent, OrderUpdateEvent, PositionUpdateEvent, CustomEvent 将在此处追加。
 */
export type StrategyEvent = CandleEvent | TimerEvent

/**
 * K 线事件——新 K 线闭合时推送。
 *
 * history 深度由 EventSubscription.historyDepth 决定。
 * history 不含当前 candle，时间升序。
 */
export interface CandleEvent {
  type: 'candle'
  /** 交易对 */
  symbol: string
  /** K 线周期 */
  interval: string
  /** 当前闭合的 K 线 */
  candle: Candle
  /** 历史 K 线（不含当前 candle，时间升序） */
  history: Candle[]
}

/** 定时器事件——按策略声明的频率推送 */
export interface TimerEvent {
  type: 'timer'
  /** 心跳频率 */
  interval: string
  /** 递增计数器 */
  tick: number
}

// ── 运行输出 ──

/**
 * Strategy Runner 的完整输出。
 *
 * 消费者按需使用各部分——编排层消费 instructions，Dashboard 消费 diagnostics。
 */
export interface StrategyOutput {
  /** 信号评估详情 */
  signals: SignalAssessment[]
  /** 策略建议的交易指令 */
  instructions: Instruction[]
  /** 运行诊断信息 */
  diagnostics: DiagnosticEntry[]
  /** 元信息 */
  metadata: OutputMetadata
}

/**
 * 策略对单条因子的评估结果。
 *
 * 一条策略可能内部用多个因子组合，每条因子的评估独立记录。
 */
export interface SignalAssessment {
  /** 因子 ID（如 'rsi-oversold', 'hhhl-uptrend'） */
  factorId: string
  /** 因子名称（人类可读） */
  factorName: string
  /** 连续因子值 [-1, 1] */
  value: number
  /**
   * 置信度 0~1。
   * - 0.9+：强信号
   * - 0.5-0.9：弱信号
   * - <0.5：噪声
   */
  confidence: number
  /** 人类可读的证据描述（如「RSI=28.5，低于阈值 30」） */
  evidence: string
  /** 评估时使用的参数快照 */
  params: Record<string, unknown>
  /** 评估时间戳 (Unix ms) */
  evaluatedAt: number
}

/**
 * 策略建议的交易指令。
 *
 * 注意：这只是建议，不包含 orderId。
 * trading-engine 在确认执行后才生成 orderId。
 */
export interface Instruction {
  /** 指令类型 */
  type: 'BUY' | 'SELL' | 'CLOSE' | 'CANCEL'
  /** 交易对 */
  symbol: string
  /** 建议数量（可选） */
  qty?: number
  /** 建议限价（可选，市价单不传） */
  price?: number
  /** 决策理由（人类可读） */
  reason: string
  /** 紧急程度 */
  urgency: 'immediate' | 'normal' | 'passive'
  /**
   * 幂等键，消费者据此去重。
   * 格式：`{strategyId}:{type}:{symbol}:{触发事件标识}`
   */
  idempotencyKey: string
}

/**
 * 运行诊断——用于观测和调试，不影响策略执行。
 */
export interface DiagnosticEntry {
  /** 级别 */
  level: 'info' | 'warn' | 'error'
  /** 诊断码（用于告警聚合和搜索） */
  code: string
  /** 人类可读的消息 */
  message: string
  /** 发生时间戳 */
  timestamp: number
}

/** 输出元信息 */
export interface OutputMetadata {
  /** 产出本次输出的策略 */
  strategyId: string
  /** 触发本次评估的事件类型 */
  triggerEvent: StrategyEventType
  /** 评估的标的 */
  symbol: string
  /** 评估耗时 (ms) */
  evaluationDurationMs: number
  /** 时间戳 (Unix ms) */
  timestamp: number
  /** 全链路追踪 ID */
  traceId: string
  /**
   * 策略级递增序号。
   *
   * 策略每次产出输出时自增，消费者可据此检测丢失或重复。
   * 首次输出为 1，stop 后重置。
   */
  sequence: number
}

// ── 策略状态 ──

/**
 * 策略生命周期状态。
 *
 * 状态转换路径：registered → active ⇄ paused → stopped，error 为自动过渡状态。
 */
export type StrategyStatus = 'registered' | 'active' | 'paused' | 'stopped' | 'error'

/** 策略异常处理策略 */
export interface StrategyErrorPolicy {
  /** 连续错误超过此次数自动停止策略（默认 3） */
  maxConsecutiveErrors: number
  /** 最短恢复间隔 ms（默认 30000） */
  minRecoveryIntervalMs: number
}

// ── Runner Context ──

/**
 * 策略上下文——Runner 在每次 onEvent 调用时注入。
 *
 * 提供跨调用状态存储、共享数据访问、Indicator 和 Rule 调用能力。
 * 策略不直接持有可变状态，而是通过 context 读写。
 */
export interface StrategyContext {
  /** 当前评估的标的 */
  symbol: string
  /** 策略 ID（与 Strategy.id 一致） */
  strategyId: string
  /** 读取策略私有状态。返回上次 setState 存入的值，首次返回 undefined */
  getState<T = unknown>(): T | undefined
  /** 写入策略私有状态。状态在策略生命周期内持久化，stop 后清除 */
  setState<T = unknown>(state: T): void
  /**
   * 获取 Runner 共享数据（如历史 K 线缓存）。
   * @param key - 数据键（如 `'candle:AAPL:1h'`）
   */
  getSharedData<T = unknown>(key: string): T | undefined
  /**
   * 调用 Indicator（纯计算），返回原始数值序列。
   * 策略可直接使用原始值做自定义判断，绕过 Rule 层。
   *
   * @param indicatorId - 指标 ID（如 'rsi', 'macd'）
   * @param candles - K 线序列（时间升序，含当前 candle）
   * @param params - 指标参数
   */
  compute(indicatorId: string, candles: Candle[], params: Record<string, unknown>): IndicatorResult
  /**
   * 调用 Rule（判断单元），返回判断结论。
   * Rule 内部组合 indicator + 条件逻辑，输出结构化结论。
   *
   * @param ruleId - 规则 ID（如 'rsi-oversold', 'hhhl-uptrend'）
   * @param candles - K 线序列（时间升序，含当前 candle）
   * @param params - 规则参数
   * @returns 判断结论（null = 无匹配）
   */
  evaluateRule(ruleId: string, candles: Candle[], params: Record<string, unknown>): FactorValue | null
}

/**
 * Indicator 计算结果。
 */
export interface IndicatorResult {
  /** 指标 ID */
  indicatorId: string
  /** 原始计算值数组（如 RSI 序列），长度 ≤ candles.length */
  values: number[]
  /** 最新值 */
  latest: number
}

/**
 * L3 合成因子输出——连续因子值 + 置信度。
 *
 * `value` 归一化到 [-1, 1]：
 * - +1.0 = 极度看多
 * -  0.0 = 完全中性
 * - -1.0 = 极度看空
 * `confidence` 表示因子计算质量 [0, 1]，不受方向影响。
 *
 * @see {@link toSignal} 将连续因子值离散化为 L4 交易信号
 * @see {@link RuleJudgement} 旧名称（@deprecated，Phase 3 移除）
 */
export interface FactorValue {
  /** 因子 ID（如 'rsi-oversold', 'macd-golden-cross'） */
  factorId: string
  /** 连续因子值 [-1, 1]，正值看多、负值看空、0 中性 */
  value: number
  /** 因子计算置信度 [0, 1] */
  confidence: number
  /** 人类可读的证据描述 */
  evidence: string
  /** 计算时使用的参数快照 */
  params: Record<string, unknown>
  /** 计算时间戳 (Unix ms) */
  timestamp: number
}

/**
 * L4 交易信号——对 L3 因子值做离散化后的方向信号。
 */
export type TradingSignal = 1 | -1 | 0

/**
 * 将 L3 因子值离散化为 L4 交易信号。
 *
 * @param fv - 因子值
 * @param longThreshold - 做多阈值，默认 0.5（value >= 0.5 触发 LONG）
 * @param shortThreshold - 做空阈值，默认 -0.5（value <= -0.5 触发 SHORT）
 * @returns 1（多）、-1（空）、0（无信号）
 */
export function toSignal(fv: FactorValue, longThreshold = 0.5, shortThreshold = -0.5): TradingSignal {
  if (fv.value >= longThreshold) return 1
  if (fv.value <= shortThreshold) return -1
  return 0
}

/**
 * Rule 判断结论。
 *
 * @deprecated 请使用 {@link FactorValue}。Phase 3 将移除本别名。
 */
export type RuleJudgement = FactorValue

// ── One-shot API ──

/**
 * 一次性扫描请求——供 Scanner / 回测使用。
 */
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

/**
 * 一次性扫描结果。
 */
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
  /** 每条规则的评估详情 */
  signals: SignalAssessment[]
}
