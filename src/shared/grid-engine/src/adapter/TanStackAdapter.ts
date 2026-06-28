/**
 * TanStack Adapter — ColumnSchema[] → ColumnDef[] 转换。
 *
 * Grid Engine 内部实现细节，业务代码不应直接调用。
 * 未来换引擎（如 AG Grid）只需写新的 Adapter，业务代码和 ColumnSchema 定义无需修改。
 *
 * @internal — 不鼓励业务层直接调用
 */

import {
  type ColumnDef,
  type Row,
  createColumnHelper,
} from '@tanstack/react-table'
import { getColumnType } from '../registry/ColumnTypeRegistry'
import type { ColumnSchema } from '../types'

/**
 * 将 EdgeLoop ColumnSchema 数组转换为 TanStack ColumnDef 数组。
 *
 * @param columns - EdgeLoop 列定义
 * @param columnHelper - TanStack ColumnHelper 实例
 * @returns TanStack ColumnDef 数组
 * @typeParam TData - 行数据类型
 *
 * @internal
 */
export function createTanStackColumns<TData extends Record<string, unknown>>(
  columns: ColumnSchema[],
  columnHelper: ReturnType<typeof createColumnHelper<TData>>,
): ColumnDef<TData, unknown>[] {
  return columns.map((col) => {
    const typeDef = getColumnType(col.type)

    // ponytail: TanStack v8 accessor 需要函数式写法绕过 deep key 类型推断
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const accessor = (columnHelper as any).accessor as (key: string, defs: Record<string, unknown>) => ColumnDef<TData, unknown>
    return accessor(col.id, {
      id: col.id,
      // 表头
      header: () => col.title,

      // ponytail: 精简 CellContext 类型 — 仅取 getValue 和 row，避免 TanStack 复杂泛型
      cell: (info: { getValue: () => unknown; row: { original: Record<string, unknown> } }) => {
        const value = info.getValue()
        if (typeDef?.renderer) {
          return typeDef.renderer(value, info.row.original, col)
        }
        // 未注册类型回退：String(value)
        return typeDef?.formatter
          ? typeDef.formatter(value, col.formatOptions)
          : String(value)
      },

      // 排序 → 委托给 ColumnTypeRegistry
      sortingFn: typeDef?.sorter
        ? (
            rowA: Row<TData>,
            rowB: Row<TData>,
            columnId: string,
          ): number => {
            const a = rowA.getValue(columnId)
            const b = rowB.getValue(columnId)
            return typeDef.sorter!(a, b)
          }
        : 'alphanumeric',

      // 过滤 → 委托给 ColumnTypeRegistry
      filterFn: typeDef?.filterMatcher
        ? (row: Row<TData>, columnId: string, filterValue: unknown): boolean =>
            typeDef.filterMatcher!(row.getValue(columnId), filterValue as Parameters<typeof typeDef.filterMatcher>[1])
        : 'auto',

      // 列宽配置
      size: col.width,
      minSize: col.minWidth ?? 50,
      maxSize: col.maxWidth ?? 500,
      enableSorting: col.sortable ?? true,
      enableColumnFilter: col.filterable ?? true,

      // 元数据（传递 ColumnSchema 信息给 Cell 组件）
      meta: {
        columnSchema: col,
        editable: col.editable ?? false,
        align: col.align ?? 'left',
      },
    })
  })
}
