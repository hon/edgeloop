import { registerRule } from '../../registry'
import { boardSelectRule } from './board-select'
import { limitUpRule } from './limit-up'
import { priceGainRangeRule } from './price-gain-range'
import { priceRangeRule } from './price-range'

/**
 * 注册 A 股域自定义规则到全局 ruleRegistry。
 */
export function registerASharesRules(): void {
  registerRule(boardSelectRule)
  registerRule(limitUpRule)
  registerRule(priceGainRangeRule)
  registerRule(priceRangeRule)
}

export { boardSelectRule, limitUpRule, priceGainRangeRule, priceRangeRule }
