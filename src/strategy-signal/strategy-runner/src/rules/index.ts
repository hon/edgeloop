import { registerRule } from './registry'
import { rsiOversoldRule } from './builtin/rsi-oversold'
import { macdGoldenCrossRule } from './builtin/macd-golden-cross'
import { macdDeathCrossRule } from './builtin/macd-death-cross'
import { bollingerTouchRule } from './builtin/bollinger-touch'
import { marketStructureRule } from './builtin/market-structure'
import { bosRule } from './builtin/bos'
import { risingStructureRule } from './builtin/rising-structure'
import { fallingStructureRule } from './builtin/falling-structure'

/**
 * 注册所有内置规则到全局 ruleRegistry。
 */
export function registerBuiltinRules(): void {
  registerRule(rsiOversoldRule)
  registerRule(macdGoldenCrossRule)
  registerRule(macdDeathCrossRule)
  registerRule(bollingerTouchRule)
  registerRule(marketStructureRule)
  registerRule(bosRule)
  registerRule(risingStructureRule)
  registerRule(fallingStructureRule)
}
