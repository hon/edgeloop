/**
 * Grid Engine 桶导出 — 公共 API 唯一入口。
 *
 * 业务代码通过本文件导入所有 Grid Engine 能力，
 * 不直接接触内部子模块。
 *
 * @see {@link ../../../../openspec/specs/global/grid-engine-architecture.md}
 * @packageDocumentation
 */

// ── 核心类型 ──
export type {
  GridSchema,
  ColumnSchema,
  ColumnTypeName,
  ViewSchema,
  ViewType,
  SortRule,
  FilterRule,
  FilterOperator,
  GroupRule,
  GridStatus,
  ValidatorConfig,
  ValidationResult,
  ValidationError,
  CellRenderer,
  CellEditor,
  CellFormatter,
  CellSorter,
  CellFilterMatcher,
  ColumnTypeDefinition,
  GridEngineOptions,
  GridEngine,
} from './types'

// ── Registry API ──
export {
  registerColumnType,
  getColumnType,
  getRegisteredTypes,
  isColumnTypeRegistered,
} from './registry'

// ── Engine — 创建 Grid Engine 实例 ──
export { createGridEngine } from './engine/GridEngine'

// ── React Hooks ──
export { useGridEngine } from './hooks/useGridEngine'
export type { UseGridEngineResult } from './hooks/useGridEngine'
export { useGridView } from './hooks/useGridView'
export type { UseGridViewResult } from './hooks/useGridView'

// ── Views ──
export { TableView, CellEditorScheduler, useEditState, executeValidators, registerValidator } from './views'
export type { TableViewProps, CellEditorSchedulerProps, EditCell, UseEditStateResult } from './views'

// ── Adapter — @internal，不导出 ──
// createTanStackColumns 仅供内部使用，业务代码通过 useGridEngine 间接使用
