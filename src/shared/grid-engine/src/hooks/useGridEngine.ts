/**
 * useGridEngine — 主 React Hook。
 *
 * 绑定 Grid Engine 到 React 组件生命周期：
 * - 挂载时创建 engine + 触发首次数据加载
 * - 将 engine 的 status/rows 同步到 React state
 * - 组件卸载时清理订阅
 *
 * 数据加载委派给 engine 自身的 `doFetch()` 方法，
 * TableView 通过 `engine.status` 读取状态，hook 返回的 `status` 同步跟随。
 *
 * @see {@link ../types.ts} GridEngine, GridStatus
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { createGridEngine } from '../engine/GridEngine'
import type { GridEngine, GridEngineOptions, GridSchema, GridStatus } from '../types'

/**
 * useGridEngine Hook 返回值。
 *
 * @typeParam TData - 行数据类型
 */
export interface UseGridEngineResult<TData extends Record<string, unknown>> {
  /** Grid Engine 实例 */
  engine: GridEngine<TData>
  /** 当前视图过滤/排序后的行 */
  rows: TData[]
  /** 当前网格状态（discriminated union） */
  status: GridStatus
  /** 重新加载数据 */
  reload: () => Promise<void>
}

/**
 * 在 React 组件中使用 Grid Engine。
 *
 * 数据加载完全委派给 engine 的 `reload()` → `doFetch()`，
 * hook 通过 `engine.subscribe` 同步 rows 和 status。
 *
 * @param schema - 网格描述
 * @param options - 引擎配置
 * @returns 引擎实例、数据行、状态、重新加载函数
 *
 * @example
 * ```tsx
 * function TradeLogGrid() {
 *   const { engine, rows, status, reload } = useGridEngine(
 *     tradeLogSchema,
 *     { dataFetcher: () => orchAPI.getTradeLogs() },
 *   )
 *
 *   if (status.type === 'loading') return <Spinner />
 *   if (status.type === 'error') return <ErrorBanner error={status.error} onRetry={reload} />
 *
 *   return <TableView engine={engine} rows={rows} />
 * }
 * ```
 */
export function useGridEngine<TData extends Record<string, unknown>>(
  schema: GridSchema<TData>,
  options: GridEngineOptions<TData>,
): UseGridEngineResult<TData> {
  // ponytail: options 引用频繁变化但 dataFetcher 通常稳定，用 ref 避免不必要的 engine 重建
  const optionsRef = useRef(options)
  const prevDataFetcher = useRef(options.dataFetcher)

  if (prevDataFetcher.current !== options.dataFetcher) {
    optionsRef.current = options
    prevDataFetcher.current = options.dataFetcher
  }

  const engine = useMemo(
    () => createGridEngine<TData>(schema, optionsRef.current),
    [schema],
  )

  // 初始状态从 engine 读取（engine 初始 _status = loading）
  const [rows, setRows] = useState<TData[]>(() => engine.getRows())
  const [status, setStatus] = useState<GridStatus>(engine.status)

  // 订阅 engine 变更 + 触发首次加载
  useEffect(() => {
    const unsub = engine.subscribe((newRows) => {
      setRows(newRows)
      setStatus(engine.status)
    })

    // 委派给 engine 自身的数据加载方法——engine 会管理 _status 并 notifyAll
    engine.reload()

    return () => {
      unsub()
    }
  }, [engine])

  // reload 也委派给 engine
  const reload = async () => {
    await engine.reload()
    setStatus(engine.status)
  }

  return { engine, rows, status, reload }
}
