/**
 * Registry 层内部类型。
 *
 * 重导出核心类型中和 Registry 相关的类型定义，
 * 保持单一导入源（`../types.ts`）的事实来源。
 *
 * @internal — 不鼓励业务代码直接引用此文件，从 `../../types.ts` 统一导入
 */

export type {
  ColumnTypeName,
  ColumnTypeDefinition,
  ColumnSchema,
  CellRenderer,
  CellEditor,
  CellFormatter,
  CellSorter,
  CellFilterMatcher,
  FilterRule,
  ValidatorConfig,
} from '../types'
