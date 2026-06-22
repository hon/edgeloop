import { registerRule } from './registry'
import { rsiOversoldRule } from './builtin/rsi-oversold'

/**
 * 注册所有内置规则到全局 ruleRegistry。
 */
export function registerBuiltinRules(): void {
  registerRule(rsiOversoldRule)
}
