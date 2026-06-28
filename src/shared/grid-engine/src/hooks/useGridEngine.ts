/**
 * useGridEngine — 主 React Hook。
 *
 * 绑定 Grid Engine 到 React 组件生命周期：
 * - 挂载时调用 createGridEngine + dataFetcher
 * - 管理 GridStatus 四种状态
 * - 组件卸载时清理订阅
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
 * @param schema - 网格描述
 * @param options - 引擎配置
 * @returns 引擎实例、数据行、状态、重新加载函数
 *
 * @example
 * ```tsx
 * function TradeLogGrid() {
 *   const { engine, rows, status, reload } = useGridEngine(
 *     tradeLogSchema,
 *     {
 *       dataFetcher: () => orchAPI.getTradeLogs(),
 *       dataMutator: {
 *         addRow: (row) => orchAPI.addTradeLog(row),
 *         updateRow: (id, changes) => orchAPI.updateTradeLog(id, changes),
 *         deleteRow: (id) => orchAPI.deleteTradeLog(id),
 *       },
 *     },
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
  // 引擎实例 — 仅 schema 变化时重建。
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

  // 内部状态 — 通过 engine.subscribe 同步
  const [rows, setRows] = useState<TData[]>(() => engine.getRows())
  const [status, setStatus] = useState<GridStatus>({ type: 'loading' })

  // 首次加载 + schema/options 变化时重新加载
  const initRef = useRef(false)

  useEffect(() => {
    // 订阅数据变更
    const unsub = engine.subscribe((newRows) => {
      setRows(newRows)
    })

    // 执行数据获取
    let cancelled = false

    const load = async () => {
      setStatus({ type: 'loading' })
      try {
        const data = await options.dataFetcher()
        if (cancelled) return
        // 注意：Engine 内部也有一份 rows，通过 subscribe 同步回来
        // ponytail: 简单方案 — reload 时 engine 内部状态和 hook 状态通过 subscribe 对齐
        // 更复杂的方案需要 engine 支持状态变更 callback
        setStatus(
          data.length === 0
            ? { type: 'empty', message: '暂无数据' }
            : { type: 'ready', rows: data as unknown[] },
        )
        setRows(data)
      } catch (err) {
        if (cancelled) return
        setStatus({
          type: 'error',
          error: err instanceof Error ? err : new Error(String(err)),
          retry: () => { load() },
        })
      }
    }

    if (!initRef.current) {
      initRef.current = true
      load()
    }

    return () => {
      cancelled = true
      unsub()
    }
  }, [engine])

  const reload = async () => {
    setStatus({ type: 'loading' })
    try {
      const data = await options.dataFetcher()
      setStatus(
        data.length === 0
          ? { type: 'empty', message: '暂无数据' }
          : { type: 'ready', rows: data as unknown[] },
      )
      setRows(data)
    } catch (err) {
      setStatus({
        type: 'error',
        error: err instanceof Error ? err : new Error(String(err)),
        retry: () => { reload() },
      })
    }
  }

  return { engine, rows, status, reload }
}
