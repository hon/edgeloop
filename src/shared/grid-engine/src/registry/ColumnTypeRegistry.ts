/**
 * ColumnType Registry — 列类型注册中心。
 *
 * 模块级 `Map` 存储所有已注册的列类型定义。
 * 与项目中 IndicatorRegistry、RuleRegistry 等保持一致的模式：
 * 函数式 API + 模块闭包 `Map`，非 Class。
 *
 * @see {@link ../../types.ts} ColumnTypeDefinition
 */

import type { ColumnTypeDefinition, ColumnTypeName } from '../types'

/** 全局列类型注册表 */
const registry = new Map<ColumnTypeName, ColumnTypeDefinition>()

/**
 * 注册一个列类型。
 *
 * @param def - 列类型定义
 * @throws 如果该类型已注册
 *
 * @example
 * ```ts
 * registerColumnType({
 *   type: 'emotion',
 *   renderer: ({ value }) => <span>{emotionToEmoji(value)}</span>,
 *   editor: ({ value, onChange }) => <EmotionPicker value={value} onChange={onChange} />,
 *   formatter: (value) => emotionToEmoji(value),
 * })
 * ```
 */
export function registerColumnType(def: ColumnTypeDefinition): void {
  if (registry.has(def.type)) {
    throw new Error(`Column type "${def.type}" is already registered`)
  }
  registry.set(def.type, def)
}

/**
 * 获取已注册的列类型定义。
 *
 * @param type - 列类型名称
 * @returns 列类型定义，未注册时返回 `undefined`
 */
export function getColumnType(type: ColumnTypeName): ColumnTypeDefinition | undefined {
  return registry.get(type)
}

/**
 * 获取所有已注册的列类型名称。
 *
 * @returns 已注册类型名称数组
 */
export function getRegisteredTypes(): ColumnTypeName[] {
  return Array.from(registry.keys())
}

/**
 * 检查某类型是否已注册。
 *
 * @param type - 列类型名称
 * @returns 是否已注册
 */
export function isColumnTypeRegistered(type: ColumnTypeName): boolean {
  return registry.has(type)
}
