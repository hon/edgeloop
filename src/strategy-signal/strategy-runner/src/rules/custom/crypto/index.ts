import { registerRule } from '../../registry'
import { oversoldBounceRule } from './oversold-bounce'
import { risingStructureRule } from './rising-structure'
import { risingStructureV2Rule } from './rising-structure-v2'
import { fallingStructureRule } from './falling-structure'
import { fallingStructureV2Rule } from './falling-structure-v2'

/**
 * 注册加密币域自定义规则到全局 ruleRegistry。
 *
 * 在 Runner 启动时调用，将应用层定义的规则模版注册到策略运行时框架。
 * 每条规则通过 `ctx.evaluateRule()` 组合内置基础规则，提供更聚焦的交易信号。
 */
export function registerCryptoRules(): void {
  registerRule(oversoldBounceRule)
  registerRule(risingStructureRule)
  registerRule(risingStructureV2Rule)
  registerRule(fallingStructureRule)
  registerRule(fallingStructureV2Rule)
}

export { oversoldBounceRule, risingStructureRule, risingStructureV2Rule, fallingStructureRule, fallingStructureV2Rule }
