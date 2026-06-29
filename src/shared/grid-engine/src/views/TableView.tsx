/**
 * TableView — Grid Engine 的 React 表格展示组件。
 *
 * 将 GridEngine 的计算结果通过 TanStack Table v8 渲染为 `<table>`。
 * 排序/过滤委托给 GridEngine（manualSorting/manualFiltering），
 * TableView 为纯展示层，不管理排序/过滤状态。
 *
 * @example
 * ```tsx
 * // 配合 useGridEngine 使用
 * const { engine, rows, status, reload } = useGridEngine(schema, options)
 * if (status.type === 'loading') return <Spinner />
 * if (status.type === 'error') return <ErrorBanner error={status.error} onRetry={reload} />
 * return <TableView engine={engine} rows={rows} columns={schema.columns} />
 *
 * // 独立使用（纯展示）
 * return <TableView rows={data} columns={schema.columns} />
 * ```
 *
 * @see {@link ../../../../openspec/specs/grid-engine--table-view/spec.md}
 * @packageDocumentation
 */

import React, { useMemo } from 'react'
import {
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
  flexRender,
} from '@tanstack/react-table'
import { createTanStackColumns } from '../adapter/TanStackAdapter'
import type { ColumnSchema, GridEngine, GridStatus } from '../types'

/**
 * TableView 组件属性。
 *
 * @typeParam TData - 行数据类型
 */
export interface TableViewProps<TData extends Record<string, unknown>> {
  /** Grid Engine 实例（可选 — 无 engine 时为纯展示模式） */
  engine?: GridEngine<TData>
  /** 行数据 */
  rows: TData[]
  /** 列定义 */
  columns: ColumnSchema[]
  /** 行点击回调 */
  onRowClick?: (row: TData) => void
  /** 附加到 `<table>` 的 CSS 类名 */
  className?: string
}

/** 列可见性过滤后生成的列定义缓存 key */
type VisibleColumnsKey = string

/**
 * 根据引擎状态或行数据计算当前展示状态。
 */
function resolveStatus(engine: GridEngine<Record<string, unknown>> | undefined, rows: unknown[]): GridStatus {
  if (engine) return engine.status
  if (rows.length === 0) return { type: 'empty', message: '暂无数据' }
  // ponytail: 独立模式下 rows 的引用作为 ready 状态的标识
  return { type: 'ready', rows: rows as unknown[] }
}

/**
 * Grid Engine 表格展示组件。
 *
 * 接收 GridEngine 实例（可选）和行数据，自动处理四种 GridStatus 状态渲染：
 * - loading → "加载中..." 指示器
 * - error → 错误信息 + 重试按钮
 * - empty → "暂无数据" 空状态
 * - ready → TanStack `<table>` 渲染
 *
 * @typeParam TData - 行数据类型，必须扩展 `Record<string, unknown>`
 */
export function TableView<TData extends Record<string, unknown>>({
  engine,
  rows,
  columns,
  onRowClick,
  className = '',
}: TableViewProps<TData>): React.ReactElement {
  // ── 列可见性：从 engine 当前视图读取 hiddenColumns ──

  const visibleColumns = useMemo<ColumnSchema[]>(() => {
    if (!engine) return columns
    const hidden = engine.getCurrentView().hiddenColumns ?? []
    // ponytail: 每次 engine.getCurrentView() 返回新对象，简单过滤
    return columns.filter((col) => !hidden.includes(col.id))
  }, [engine, columns])

  // ── TanStack Table 设置 ──

  // ponytail: columnHelper 不依赖 TData 泛型变化
  const columnHelper = useMemo(() => createColumnHelper<TData>(), [])

  const columnDefs = useMemo(
    () => createTanStackColumns(visibleColumns, columnHelper),
    [visibleColumns, columnHelper],
  )

  const table = useReactTable<TData>({
    data: rows,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    // ponytail: 排序/过滤委托给 GridEngine，TanStack 不参与
    manualSorting: true,
    manualFiltering: true,
  })

  // ── 状态渲染 ──

  const status = resolveStatus(engine as GridEngine<Record<string, unknown>> | undefined, rows as unknown[])

  switch (status.type) {
    case 'loading':
      return <div className="ge-loading">加载中...</div>

    case 'error':
      return (
        <div className="ge-error">
          <span>{status.error.message}</span>
          <button
            onClick={() => {
              // ponytail: 重试时调用 engine.reload()；retry() 也做相同的事
              engine?.reload()
            }}
          >
            重试
          </button>
        </div>
      )

    case 'empty':
      return <div className="ge-empty">{status.message ?? '暂无数据'}</div>

    case 'ready':
      return (
        <table className={`ge-table ${className}`.trim()}>
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="ge-header-row">
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="ge-th"
                    style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className="ge-body-row"
                onClick={() => onRowClick?.(row.original)}
                style={{ cursor: onRowClick ? 'pointer' : undefined }}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="ge-td">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )
  }
}
