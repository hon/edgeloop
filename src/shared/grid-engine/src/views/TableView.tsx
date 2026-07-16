/**
 * TableView — Grid Engine 的 React 表格展示组件。
 *
 * 将 GridEngine 的计算结果通过 TanStack Table v8 渲染为 `<table>`。
 * 排序/过滤委托给 GridEngine（manualSorting/manualFiltering），
 * TableView 为纯展示层，不管理排序/过滤状态。
 * Phase 4 扩展：Cell 编辑、键盘导航、ARIA 标注。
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

import React, { useMemo, useState, useCallback, useRef, useLayoutEffect } from 'react'
import {
  createColumnHelper,
  getCoreRowModel,
  useReactTable,
  flexRender,
} from '@tanstack/react-table'
import { createTanStackColumns } from '../adapter/TanStackAdapter'
import type { ColumnSchema, GridEngine, GridStatus } from '../types'
import { CellEditorScheduler } from './CellEditorScheduler'
import { useEditState } from './useEditState'
import { executeValidators } from './validators'
import { getColumnType } from '../registry/ColumnTypeRegistry'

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
  /** Cell 值变更回调 */
  onCellChange?: (rowIndex: number, columnId: string, value: unknown) => void
  /** 附加到 `<table>` 的 CSS 类名 */
  className?: string
  /** 附加到外部容器 `<div>` 的 CSS 类名 */
  wrapperClassName?: string
}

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
 * 根据列 ID 和当前排序规则获取 aria-sort 值。
 */
function getAriaSort(columnId: string, sortRules?: { columnId: string; direction: 'asc' | 'desc' }[]): 'ascending' | 'descending' | undefined {
  const rule = sortRules?.find((s) => s.columnId === columnId)
  if (!rule) return undefined
  return rule.direction === 'asc' ? 'ascending' : 'descending'
}

/**
 * Grid Engine 表格展示组件。
 *
 * 接收 GridEngine 实例（可选）和行数据，自动处理四种 GridStatus 状态渲染：
 * - loading → "加载中..." 指示器
 * - error → 错误信息 + 重试按钮
 * - empty → "暂无数据" 空状态
 * - ready → TanStack `<table>` 渲染（支持 Cell 编辑、键盘导航、ARIA）
 *
 * @typeParam TData - 行数据类型，必须扩展 `Record<string, unknown>`
 */
export function TableView<TData extends Record<string, unknown>>({
  engine,
  rows,
  columns,
  onRowClick,
  onCellChange,
  className = '',
  wrapperClassName = '',
}: TableViewProps<TData>): React.ReactElement {
  // ── 编辑状态 ──

  const { editCell, enterEdit, exitEdit, cancelEdit } = useEditState()
  const [focusedCell, setFocusedCell] = useState<{ rowIndex: number; columnId: string } | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const editValueRef = useRef<unknown>(null)

  // ── 列可见性：从 engine 当前视图读取 hiddenColumns ──

  const visibleColumns = useMemo<ColumnSchema[]>(() => {
    if (!engine) return columns
    const hidden = engine.getCurrentView().hiddenColumns ?? []
    return columns.filter((col) => !hidden.includes(col.id))
  }, [engine, columns])

  // ── 排序状态（用于 aria-sort） ──

  const sortRules = engine?.getCurrentView()?.sort

  // ── 编辑器回调 ──

  const handleChange = useCallback((newValue: unknown) => {
    editValueRef.current = newValue
    setValidationError(null)
  }, [])

  const handleCellSave = useCallback(
    (savedValue: unknown) => {
      if (!editCell) return

      const col = visibleColumns.find((c) => c.id === editCell.columnId)
      if (!col) { exitEdit(); return }

      const typeDef = getColumnType(col.type)
      const validators = [...(typeDef?.defaultValidators ?? []), ...(col.validators ?? [])]

      if (validators.length > 0) {
        const result = executeValidators(validators, savedValue)
        if (!result.valid) {
          setValidationError(result.errors[0].message)
          return
        }
      }

      setValidationError(null)
      onCellChange?.(editCell.rowIndex, editCell.columnId, savedValue)
      exitEdit()
    },
    [editCell, visibleColumns, onCellChange, exitEdit],
  )

  const handleBlur = useCallback(() => {
    handleCellSave(editValueRef.current)
  }, [handleCellSave])

  const handleCancel = useCallback(() => {
    editValueRef.current = null
    setValidationError(null)
    cancelEdit()
  }, [cancelEdit])

  const handleCellClick = useCallback(
    (rowIndex: number, columnId: string, editable: boolean | undefined) => {
      if (!editable) return
      editValueRef.current = rows[rowIndex]?.[columnId]
      enterEdit(rowIndex, columnId)
    },
    [enterEdit, rows],
  )

  // ── 键盘导航 ──

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTableElement>) => {
      // 无焦点时首次按键从 (0, 第一列) 开始
      if (!focusedCell && !editCell) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          setFocusedCell({ rowIndex: 0, columnId: visibleColumns[0]?.id ?? '' })
        }
        return
      }

      const current = editCell ?? focusedCell
      if (!current) return

      const colIndex = visibleColumns.findIndex((c) => c.id === current.columnId)
      if (colIndex === -1) return

      const maxRow = rows.length - 1
      const maxCol = visibleColumns.length - 1

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault()
          if (current.rowIndex < maxRow) {
            setFocusedCell({ ...current, rowIndex: current.rowIndex + 1 })
          }
          break
        case 'ArrowUp':
          e.preventDefault()
          if (current.rowIndex > 0) {
            setFocusedCell({ ...current, rowIndex: current.rowIndex - 1 })
          }
          break
        case 'ArrowLeft':
          e.preventDefault()
          if (colIndex > 0) {
            setFocusedCell({ rowIndex: current.rowIndex, columnId: visibleColumns[colIndex - 1].id })
          }
          break
        case 'ArrowRight':
          e.preventDefault()
          if (colIndex < maxCol) {
            setFocusedCell({ rowIndex: current.rowIndex, columnId: visibleColumns[colIndex + 1].id })
          }
          break
        case 'Enter':
          e.preventDefault()
          if (editCell) {
            // 已在编辑中：确认保存
            handleCellSave(editValueRef.current)
          } else {
            // 进入编辑
            const col = visibleColumns.find((c) => c.id === current.columnId)
            if (col?.editable) {
              editValueRef.current = rows[current.rowIndex]?.[current.columnId]
              enterEdit(current.rowIndex, current.columnId)
            }
          }
          break
        case 'Escape':
          e.preventDefault()
          handleCancel()
          break
        case 'Tab':
          // ponytail: 让 Tab 键使用默认浏览器行为
          break
      }
    },
    [editCell, focusedCell, visibleColumns, rows, enterEdit, handleCellSave, handleCancel],
  )

  // ── TanStack Table 设置 ──

  const columnHelper = useMemo(() => createColumnHelper<TData>(), [])

  const columnDefs = useMemo(
    () => createTanStackColumns(visibleColumns, columnHelper),
    [visibleColumns, columnHelper],
  )

  const table = useReactTable<TData>({
    data: rows,
    columns: columnDefs,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualFiltering: true,
    enableColumnResizing: true,
    columnResizeMode: 'onChange',
  })

  // ── 状态渲染 ──

  const status = resolveStatus(engine as GridEngine<Record<string, unknown>> | undefined, rows as unknown[])

  // ── 初始列宽：填满容器 ──
  // 在数据加载完毕后（status=ready），测量容器宽度并等比例分配每列宽度。
  // 用户手动拖拽后不覆盖，因为 sizingDone 标记仅第一次生效。
  // ponytail: 无需额外的 resize observer，仅首次分发即可

  const wrapperRef = useRef<HTMLDivElement>(null)
  const sizingDone = useRef(false)

  useLayoutEffect(() => {
    if (status.type !== 'ready' && status.type !== 'empty') return
    if (sizingDone.current || visibleColumns.length === 0) return
    const el = wrapperRef.current
    if (!el) return

    const containerWidth = el.clientWidth
    if (containerWidth <= 0) return

    const totalWidth = visibleColumns.reduce((s, c) => s + (c.width ?? 150), 0)
    if (totalWidth <= 0 || totalWidth >= containerWidth) return

    const ratio = containerWidth / totalWidth
    const sizing: Record<string, number> = {}
    for (const col of visibleColumns) {
      const base = col.width ?? 150
      const minW = col.minWidth ?? 50
      const maxW = col.maxWidth ?? 500
      sizing[col.id] = Math.min(Math.max(Math.round(base * ratio), minW), maxW)
    }
    table.setColumnSizing(sizing)
    sizingDone.current = true
  }, [status, visibleColumns, table])

  switch (status.type) {
    case 'loading':
      return <div className="ge-loading">加载中...</div>

    case 'error':
      return (
        <div className="ge-error">
          <span>{status.error.message}</span>
          <button
            onClick={() => {
              engine?.reload()
            }}
          >
            重试
          </button>
        </div>
      )

    case 'empty':
    case 'ready': {
      const isEditing = (rowIndex: number, colId: string): boolean =>
        editCell !== null && editCell.rowIndex === rowIndex && editCell.columnId === colId

      const isFocused = (rowIndex: number, colId: string): boolean =>
        focusedCell !== null && focusedCell.rowIndex === rowIndex && focusedCell.columnId === colId

      const bodyRows = table.getRowModel().rows

      return (
        <div ref={wrapperRef} className={`ge-wrapper ${wrapperClassName}`.trim()}>
        <table
          role="grid"
          className={`ge-table ${className}`.trim()}
          onKeyDown={handleKeyDown}
          tabIndex={0}
        >
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="ge-header-row">
                {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      className="ge-th"
                      role="columnheader"
                      aria-sort={getAriaSort(header.column.id, sortRules)}
                      style={{ width: header.getSize(), position: 'relative' }}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getCanResize() && (
                        <div
                          onMouseDown={header.getResizeHandler()}
                          onTouchStart={header.getResizeHandler()}
                          style={{
                            position: 'absolute',
                            right: 0,
                            top: 0,
                            bottom: 0,
                            width: '5px',
                            cursor: 'col-resize',
                            touchAction: 'none',
                            backgroundColor: header.column.getIsResizing() ? '#3b82f6' : 'transparent',
                          }}
                        />
                      )}
                    </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {bodyRows.length > 0 ? (
              bodyRows.map((row, rowIndex) => (
                <tr
                  key={row.id}
                  className="ge-body-row"
                  aria-rowindex={rowIndex + 1}
                  onClick={() => onRowClick?.(row.original)}
                  style={{ cursor: onRowClick ? 'pointer' : undefined }}
                >
                  {row.getVisibleCells().map((cell) => {
                    const colId = cell.column.id
                    const editing = isEditing(rowIndex, colId)
                    const focused = isFocused(rowIndex, colId)
                    const col = visibleColumns.find((c) => c.id === colId)

                    return (
                      <td
                        key={cell.id}
                        className="ge-td"
                        role="gridcell"
                        aria-readonly={!col?.editable ? 'true' : undefined}
                        aria-selected={editing || focused ? 'true' : undefined}
                        onClick={() => handleCellClick(rowIndex, colId, col?.editable)}
                        tabIndex={editing ? 0 : -1}
                        style={{ position: 'relative' }}
                      >
                        {editing && col ? (
                          <>
                            <CellEditorScheduler
                              column={col}
                              value={rows[rowIndex]?.[colId]}
                              row={(rows[rowIndex] ?? {}) as Record<string, unknown>}
                              onChange={handleChange}
                              onBlur={handleBlur}
                              onCancel={handleCancel}
                            />
                            {validationError && (
                              <span
                                style={{
                                  color: 'red',
                                  fontSize: '0.75em',
                                  position: 'absolute',
                                  bottom: '-1.2em',
                                  left: 0,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {validationError}
                              </span>
                            )}
                          </>
                        ) : (
                          flexRender(cell.column.columnDef.cell, cell.getContext())
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))
            ) : (
              <tr>
                <td className="ge-empty-row" colSpan={visibleColumns.length}>
                  {status.type === 'empty' ? (status.message ?? '暂无数据') : ''}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      )
    }
  }
}
