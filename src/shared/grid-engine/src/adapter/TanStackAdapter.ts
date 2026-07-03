/**
 * TanStack Adapter — ColumnSchema[] → ColumnDef[] 转换。
 *
 * Grid Engine 内部实现细节，业务代码不应直接调用。
 * 未来换引擎（如 AG Grid）只需写新的 Adapter，业务代码和 ColumnSchema 定义无需修改。
 *
 * 支持按 ColumnSchema.groupId 分组输出嵌套 ColumnDef[]，
 * TanStack 原生将其渲染为多级表头。
 *
 * @internal — 不鼓励业务层直接调用
 */

import {
  type ColumnDef,
  type Row,
  createColumnHelper,
} from '@tanstack/react-table'
import React from 'react'
import { getColumnType } from '../registry/ColumnTypeRegistry'
import type { ColumnSchema } from '../types'

/**
 * 将单列 ColumnSchema 转为 TanStack ColumnDef。
 *
 * @param col - EdgeLoop 列定义
 * @param columnHelper - TanStack ColumnHelper 实例
 * @returns TanStack ColumnDef
 */
function createColumnDef<TData extends Record<string, unknown>>(
  col: ColumnSchema,
  columnHelper: ReturnType<typeof createColumnHelper<TData>>,
): ColumnDef<TData, unknown> {
  const typeDef = getColumnType(col.type)

  // ponytail: TanStack v8 accessor 需要函数式写法绕过 deep key 类型推断
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const accessor = (columnHelper as any).accessor as (key: string, defs: Record<string, unknown>) => ColumnDef<TData, unknown>
  return accessor(col.id, {
    id: col.id,
    header: () => col.description
      ? React.createElement('span', { title: col.description }, col.title)
      : col.title,
    cell: (info: { getValue: () => unknown; row: { original: Record<string, unknown> } }) => {
      const value = info.getValue()
      if (typeDef?.renderer) {
        return typeDef.renderer(value, info.row.original, col)
      }
      return typeDef?.formatter
        ? typeDef.formatter(value, col.formatOptions)
        : String(value)
    },
    sortingFn: typeDef?.sorter
      ? (rowA: Row<TData>, rowB: Row<TData>, columnId: string): number => {
          const a = rowA.getValue(columnId)
          const b = rowB.getValue(columnId)
          return typeDef.sorter!(a, b)
        }
      : 'alphanumeric',
    filterFn: typeDef?.filterMatcher
      ? (row: Row<TData>, columnId: string, filterValue: unknown): boolean =>
          typeDef.filterMatcher!(row.getValue(columnId), filterValue as Parameters<typeof typeDef.filterMatcher>[1])
      : 'auto',
    size: col.width,
    minSize: col.minWidth ?? 50,
    maxSize: col.maxWidth ?? 500,
    enableSorting: col.sortable ?? true,
    enableColumnFilter: col.filterable ?? true,
    meta: {
      columnSchema: col,
      editable: col.editable ?? false,
      align: col.align ?? 'left',
    },
  })
}

/**
 * 将 EdgeLoop ColumnSchema 数组转换为 TanStack ColumnDef 数组。
 *
 * 支持列分组：相邻且 groupId 相同的列自动合并为嵌套 ColumnDef（多级表头）。
 * 不带 groupId 的列保持原有平铺行为。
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
  // ── 第一步：按顺序收集分组 ──

  const result: ColumnDef<TData, unknown>[] = []

  let i = 0
  while (i < columns.length) {
    const col = columns[i]

    if (!col.groupId) {
      // 不带 groupId → 独立列
      result.push(createColumnDef(col, columnHelper))
      i++
      continue
    }

    // 带 groupId → 收集同组连续列
    const groupId = col.groupId
    const groupTitle = col.groupTitle ?? groupId
    const groupColumns: ColumnSchema[] = []
    while (i < columns.length && columns[i].groupId === groupId) {
      groupColumns.push(columns[i])
      i++
    }

    result.push({
      id: `group:${groupId}`,
      header: () => groupTitle,
      columns: groupColumns.map((gc) => createColumnDef(gc, columnHelper)),
      enableSorting: false,
      enableColumnFilter: false,
      // ponytail: 组列无 columnSchema 元数据，TableView 渲染时按 id 跳过
      meta: { columnSchema: undefined, editable: false, align: 'left' },
    } as ColumnDef<TData, unknown>)
  }

  return result
}
