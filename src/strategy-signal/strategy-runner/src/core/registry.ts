import type { Strategy } from './types'

/**
 * 全局策略注册表。
 *
 * 以 strategy.id 为键，存储所有已注册的策略定义。
 * RunnerService 在 registerStrategy 时写入，在 unregisterStrategy 时移除。
 */
export const strategyRegistry = new Map<string, Strategy>()

/**
 * 注册一条策略到全局注册表。
 *
 * @param strategy - 策略定义
 * @throws 如果 strategy.id 已存在（重复注册）
 */
export function registerStrategy(strategy: Strategy): void {
  if (strategyRegistry.has(strategy.id)) {
    throw new Error(`Strategy "${strategy.id}" is already registered`)
  }
  strategyRegistry.set(strategy.id, strategy)
}

/**
 * 从全局注册表移除一条策略。
 *
 * @param id - 策略 ID
 */
export function unregisterStrategy(id: string): void {
  strategyRegistry.delete(id)
}

/**
 * 按 ID 查找策略。
 *
 * @param id - 策略 ID
 * @returns 策略定义，不存在时返回 undefined
 */
export function getStrategy(id: string): Strategy | undefined {
  return strategyRegistry.get(id)
}

/**
 * 列出所有已注册的策略。
 *
 * @returns 策略定义数组（快照）
 */
export function listStrategies(): Strategy[] {
  return [...strategyRegistry.values()]
}
