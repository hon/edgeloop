/**
 * useGridView — 视图管理 Hook。
 *
 * 管理当前视图的排序/过滤/隐藏列状态。
 * 视图切换时自动应用该视图的预设规则。
 *
 * @see {@link ../types.ts} ViewSchema, SortRule, FilterRule
 */

import { useCallback, useMemo } from 'react'
import type { GridEngine, SortRule, FilterRule, ViewSchema } from '../types'

/**
 * useGridView Hook 返回值。
 */
export interface UseGridViewResult {
  /** 当前视图定义 */
  currentView: ViewSchema
  /** 切换到指定视图 */
  setView: (viewId: string) => void
  /** 设置排序规则 */
  setSort: (rules: SortRule[]) => void
  /** 设置过滤规则 */
  setFilter: (rules: FilterRule[]) => void
  /** 切换列可见性 */
  toggleColumn: (columnId: string) => void
}

/**
 * 管理当前视图的排序/过滤/隐藏列状态。
 *
 * @param engine - Grid Engine 实例
 * @returns 视图状态和操作方法
 *
 * @example
 * ```tsx
 * function GridToolbar({ engine }: { engine: GridEngine<TradeLog> }) {
 *   const { currentView, setView, setSort } = useGridView(engine)
 *
 *   return (
 *     <div>
 *       <Select value={currentView.id} onValueChange={setView}>
 *         <SelectItem value="table">表格</SelectItem>
 *         <SelectItem value="board">看板</SelectItem>
 *       </Select>
 *     </div>
 *   )
 * }
 * ```
 */
export function useGridView<TData extends Record<string, unknown>>(
  engine: GridEngine<TData>,
): UseGridViewResult {
  const currentView = engine.getCurrentView()

  const setView = useCallback(
    (viewId: string) => {
      engine.setView(viewId)
    },
    [engine],
  )

  const setSort = useCallback(
    (rules: SortRule[]) => {
      engine.sort(rules)
    },
    [engine],
  )

  const setFilter = useCallback(
    (rules: FilterRule[]) => {
      engine.filter(rules)
    },
    [engine],
  )

  const toggleColumn = useCallback(
    (columnId: string) => {
      const view = engine.getCurrentView()
      const hidden = view.hiddenColumns ?? []
      if (hidden.includes(columnId)) {
        engine.showColumn(columnId)
      } else {
        engine.hideColumn(columnId)
      }
    },
    [engine],
  )

  return { currentView, setView, setSort, setFilter, toggleColumn }
}
