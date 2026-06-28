/**
 * ColumnType Registry 桶导出。
 *
 * import 本文件时自动注册内建列类型（default-types 的 side-effect），
 * 同时导出所有 Registry API。
 */

// import side-effect: 自动注册 9 种内建列类型
import './default-types'

// 导出 Registry API
export { registerColumnType, getColumnType, getRegisteredTypes, isColumnTypeRegistered } from './ColumnTypeRegistry'

// 重导出 Registry 相关类型
export type {
  ColumnTypeName,
  ColumnTypeDefinition,
  CellRenderer,
  CellEditor,
  CellFormatter,
  CellSorter,
  CellFilterMatcher,
} from '../types'
