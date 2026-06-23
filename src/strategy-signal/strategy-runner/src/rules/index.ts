import { registerRule } from './registry'
import { rsiOversoldRule } from './builtin/rsi-oversold'
import { macdCrossRule } from './builtin/macd-cross'
import { bollingerTouchRule } from './builtin/bollinger-touch'

/**
 * 注册所有内置规则到全局 ruleRegistry。
 */
export function registerBuiltinRules(): void {
  registerRule(rsiOversoldRule)
  registerRule(macdCrossRule)
  registerRule(bollingerTouchRule)
}
