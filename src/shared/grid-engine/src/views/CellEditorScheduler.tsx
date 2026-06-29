/**
 * CellEditorScheduler — 编辑调度器组件。
 *
 * 根据列类型从 ColumnTypeRegistry 中查找对应的 CellEditor，
 * 渲染编辑器并绑定 value / onChange / onBlur / onCancel 回调。
 *
 * @packageDocumentation
 */

import React, { useEffect, useRef } from 'react'
import { getColumnType } from '../registry/ColumnTypeRegistry'
import type { ColumnSchema } from '../types'

/** CellEditorScheduler 属性 */
export interface CellEditorSchedulerProps {
  /** 列定义 */
  column: ColumnSchema
  /** 当前值 */
  value: unknown
  /** 当前行数据 */
  row: Record<string, unknown>
  /** 值变更回调 */
  onChange: (newValue: unknown) => void
  /** 失焦回调 */
  onBlur: () => void
  /** 取消编辑回调 */
  onCancel: () => void
}

/**
 * 列类型编辑器调度组件。
 *
 * 通过 Registry 查找 editor，渲染在 Cell 中。
 * 当列类型无编辑器（editor: undefined）时返回 null。
 */
export function CellEditorScheduler({
  column,
  value,
  row,
  onChange,
  onBlur,
  onCancel,
}: CellEditorSchedulerProps): React.ReactNode {
  const typeDef = getColumnType(column.type)
  const editor = typeDef?.editor

  if (!editor) return null

  return editor({
    value,
    row,
    column,
    onChange,
    onBlur,
    onCancel,
    autoFocus: true,
  })
}
