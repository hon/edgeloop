import { breakoutRule } from './price-action/breakout'
import { maCrossRule } from './ta/ma-cross'
import { volumeSpikeRule } from './ta/volume-spike'
import { rsiRule } from './ta/rsi'
import { macdRule } from './ta/macd'
import { bollingerRule } from './ta/bollinger'
import { stochasticRule } from './ta/stochastic'
import type { ScanRule } from './types'

/**
 * 规则注册表。
 *
 * 按规则 type ID 索引，供 scanner-service 根据请求中的 type 查找对应规则。
 */
export const ruleRegistry = new Map<string, ScanRule>()

/**
 * 注册一条规则的便捷函数。
 */
export function registerRule(rule: ScanRule): void {
  if (ruleRegistry.has(rule.id)) {
    throw new Error(`Rule "${rule.id}" is already registered`)
  }
  ruleRegistry.set(rule.id, rule)
}

/**
 * 按 ID 查找规则。
 *
 * @param id - 规则类型 ID
 * @returns 规则实例
 * @throws 未注册时抛出错误
 */
export function getRule(id: string): ScanRule {
  const rule = ruleRegistry.get(id)
  if (!rule) {
    throw new Error(`Unknown rule type: "${id}"`)
  }
  return rule
}

// 注册内置规则
registerRule(volumeSpikeRule)
registerRule(maCrossRule)
registerRule(breakoutRule)
registerRule(rsiRule)
registerRule(macdRule)
registerRule(bollingerRule)
registerRule(stochasticRule)
