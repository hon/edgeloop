import { registerRule } from './registry'
import { rsiOversoldRule } from './builtin/rsi-oversold'
import { macdGoldenCrossRule } from './builtin/macd-golden-cross'
import { macdDeathCrossRule } from './builtin/macd-death-cross'
import { bollingerTouchRule } from './builtin/bollinger-touch'
import { marketStructureRule } from './builtin/market-structure'
import { marketStructureV2Rule } from './builtin/market-structure-v2'
import { bosRule } from './builtin/bos'

/**
 * 注册所有内置规则到全局 ruleRegistry。
 *
 * 仅含框架级基础规则。域自定义规则（如 crypto 的 rising-structure）通过
 * `registerCryptoRules()` 在 Runner 启动时单独注册。
 */
export function registerBuiltinRules(): void {
  registerRule(rsiOversoldRule)
  registerRule(macdGoldenCrossRule)
  registerRule(macdDeathCrossRule)
  registerRule(bollingerTouchRule)
  registerRule(marketStructureRule)
  registerRule(marketStructureV2Rule)
  registerRule(bosRule)
}
