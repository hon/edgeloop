import { registerRule } from './registry'
import { rsiOversoldRule } from './builtin/rsi-oversold'
import { macdGoldenCrossRule } from './builtin/macd-golden-cross'
import { macdDeathCrossRule } from './builtin/macd-death-cross'
import { bollingerTouchRule } from './builtin/bollinger-touch'
import { oversoldBounceRule } from './builtin/oversold-bounce'
import { marketStructureRule } from './builtin/market-structure'
import { bosRule } from './builtin/bos'

/**
 * 注册所有内置规则到全局 ruleRegistry。
 */
export function registerBuiltinRules(): void {
  registerRule(rsiOversoldRule)
  registerRule(macdGoldenCrossRule)
  registerRule(macdDeathCrossRule)
  registerRule(bollingerTouchRule)
  registerRule(oversoldBounceRule)
  registerRule(marketStructureRule)
  registerRule(bosRule)
}
