/**
 * Strategy Runner Library 入口。
 *
 * 供应用层通过 `@hon/edgeloop/strategy-runner/lib` 导入纯类型和注册函数，
 * 在应用层实现自定义规则（Rule）和策略（Strategy）。
 *
 * 不含服务端启动逻辑（`main()`、`RunnerService`、`runOneShot()`、`PgDataStore` 等），
 * 导入无副作用——不会启动 HTTP 服务器或连接数据库。
 *
 * @example
 * ```ts
 * // 在 apps/crypto/server/src/rules/my-rule.ts 中
 * import type { Rule, RuleContext, FactorValue } from '@hon/edgeloop/strategy-runner/lib'
 * import type { Candle } from '@hon/edgeloop-types'
 *
 * export const myRule: Rule = {
 *   id: 'my-rule',
 *   name: '我的规则',
 *   description: '...',
 *   evaluate(candles, params, ctx) { ... },
 * }
 * ```
 *
 * @module
 */

// ── 核心类型（纯类型导出，供 import type 使用）──
export type {
  // Strategy 契约
  Strategy,
  StrategyStatus,
  StrategyErrorPolicy,
  StrategyContext,
  // 事件系统
  StrategyEvent,
  StrategyEventType,
  EventSubscription,
  CandleEvent,
  TimerEvent,
  // 输出结构
  StrategyOutput,
  SignalAssessment,
  Instruction,
  DiagnosticEntry,
  OutputMetadata,
  // 指标 & 规则
  FactorValue,
  IndicatorResult,
  RuleJudgement,  // @deprecated — 请使用 FactorValue
  // 信号
  TradingSignal,
  // One-shot API
  OneShotRequest,
  OneShotResult,
  OneShotMatchedSymbol,
} from './core/types'

export type { Indicator } from './indicators/types'
export type { Rule, RuleContext } from './rules/types'

// ── 注册函数 & 注册表（运行时，供应用层启动时注册自定义规则/指标）──
export { registerRule, getRule, ruleRegistry } from './rules/registry'
export { registerIndicator, getIndicator, indicatorRegistry } from './indicators/registry'
export { registerBuiltinIndicators } from './indicators'
export { registerBuiltinRules } from './rules'
export { createRuleContext } from './core/context'
export { toSignal } from './core/types'

// ── 域自定义规则（应用层可通过 lib 导入 re-export）──
export { registerCryptoRules, risingStructureRule, risingStructureV2Rule, fallingStructureRule, fallingStructureV2Rule } from './rules/custom/crypto'
export { registerASharesRules, boardSelectRule, limitUpRule, priceGainRangeRule } from './rules/custom/a-shares'
