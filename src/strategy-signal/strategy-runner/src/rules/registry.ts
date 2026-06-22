import type { Rule } from './types'

export const ruleRegistry = new Map<string, Rule>()

/**
 * 注册一条规则，重复注册会抛出异常。
 */
export function registerRule(rule: Rule): void {
  if (ruleRegistry.has(rule.id)) {
    throw new Error(`Rule "${rule.id}" is already registered`)
  }
  ruleRegistry.set(rule.id, rule)
}

/**
 * 按 id 查找规则，未找到时抛出异常。
 */
export function getRule(id: string): Rule {
  const rule = ruleRegistry.get(id)
  if (!rule) throw new Error(`Unknown rule: "${id}"`)
  return rule
}
