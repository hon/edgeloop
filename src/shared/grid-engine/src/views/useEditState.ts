/**
 * useEditState — Cell 编辑状态管理 Hook。
 *
 * 跟踪哪个 Cell (rowIndex, columnId) 正在被编辑。
 * 编辑状态是 UI 层行为，不存储在 GridEngine 中。
 *
 * @example
 * ```ts
 * const { editCell, enterEdit, exitEdit, cancelEdit } = useEditState()
 * // 点击 Cell → enterEdit(rowIndex, columnId)
 * // Blur → exitEdit()
 * // Esc → cancelEdit()
 * ```
 *
 * @packageDocumentation
 */

import { useState, useCallback } from 'react'

/** 编辑中的 Cell 位置 */
export interface EditCell {
  rowIndex: number
  columnId: string
}

/** 编辑状态管理返回值 */
export interface UseEditStateResult {
  /** 当前编辑中的 Cell，无编辑时为 null */
  editCell: EditCell | null
  /** 进入编辑模式 */
  enterEdit: (rowIndex: number, columnId: string) => void
  /** 退出编辑模式（保存） */
  exitEdit: () => void
  /** 取消编辑模式（还原） */
  cancelEdit: () => void
}

/**
 * 管理 Cell 编辑状态。
 *
 * @returns 编辑状态和操作方法
 */
export function useEditState(): UseEditStateResult {
  const [editCell, setEditCell] = useState<EditCell | null>(null)

  const enterEdit = useCallback((rowIndex: number, columnId: string) => {
    setEditCell({ rowIndex, columnId })
  }, [])

  const exitEdit = useCallback(() => {
    setEditCell(null)
  }, [])

  const cancelEdit = useCallback(() => {
    setEditCell(null)
  }, [])

  return { editCell, enterEdit, exitEdit, cancelEdit }
}
