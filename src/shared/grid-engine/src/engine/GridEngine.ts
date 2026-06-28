/**
 * Grid Engine 实例 — createGridEngine 工厂函数。
 *
 * 返回 plain object（非 Class），内部使用模块级闭包管理状态，
 * 与 React 渲染周期天然对齐。
 *
 * @see {@link ../types.ts} GridEngine 接口
 */

import type {
  ColumnSchema,
  FilterRule,
  GridEngine,
  GridEngineOptions,
  GridSchema,
  GridStatus,
  GroupRule,
  SortRule,
  ViewSchema,
} from '../types'

/**
 * 创建一个 Grid Engine 实例。
 *
 * @param schema - 网格描述（列定义 + 默认视图）
 * @param options - 引擎配置
 * @returns GridEngine 实例
 * @throws 如果 schema.views 为空
 *
 * @example
 * ```ts
 * const engine = createGridEngine(schema, {
 *   dataFetcher: () => api.getTradeLogs(),
 *   dataMutator: {
 *     addRow: (row) => api.addTradeLog(row),
 *     updateRow: (id, changes) => api.updateTradeLog(id, changes),
 *     deleteRow: (id) => api.deleteTradeLog(id),
 *   },
 * })
 * ```
 */
export function createGridEngine<TData extends Record<string, unknown>>(
  schema: GridSchema<TData>,
  options: GridEngineOptions<TData>,
): GridEngine<TData> {
  // ── 参数校验 ──

  if (!schema.views || schema.views.length === 0) {
    throw new Error('GridSchema.views must contain at least one view')
  }

  // ── 内部状态 ──

  const pk = options.primaryKey ?? 'id'
  let rows: TData[] = []
  let currentViewIndex = 0
  let currentView: ViewSchema = { ...schema.views[0] }
  const subscribers = new Set<(r: TData[]) => void>()

  // ═══════════════════════════════════════════════════════════════
  // 状态管理
  // ═══════════════════════════════════════════════════════════════

  let _status: GridStatus = { type: 'loading' }

  function setStatus(s: GridStatus): void {
    _status = s
  }

  // ═══════════════════════════════════════════════════════════════
  // 数据获取与刷新
  // ═══════════════════════════════════════════════════════════════

  /** 执行 dataFetcher，管理状态流转 */
  async function doFetch(): Promise<void> {
    setStatus({ type: 'loading' })
    notifyAll()

    try {
      const data = await options.dataFetcher()
      // ponytail: clone 防止 dataFetcher 返回的数组被内部 splice/push 污染原始引用
      rows = [...data]

      if (rows.length === 0) {
        setStatus({ type: 'empty', message: '暂无数据' })
      } else {
        setStatus({ type: 'ready', rows: [...rows] as unknown[] })
      }
    } catch (err) {
      setStatus({
        type: 'error',
        error: err instanceof Error ? err : new Error(String(err)),
        retry: () => { doFetch() },
      })
    }

    notifyAll()
  }

  /** 通知所有订阅者 */
  function notifyAll(): void {
    const snapshot = getComputedRows()
    for (const sub of subscribers) {
      sub(snapshot)
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // 排序 / 过滤 / 分组 计算
  // ═══════════════════════════════════════════════════════════════

  /**
   * 应用当前视图的排序/过滤/分组，返回计算后的行。
   *
   * ponytail: 简单实现 — O(n log n) 排序 + O(n) 过滤。
   * 数据量大时通过 API 参数下推到 PG。
   */
  function getComputedRows(): TData[] {
    let result = [...rows]

    // 过滤
    if (currentView.filter && currentView.filter.length > 0) {
      result = result.filter((row) =>
        currentView.filter!.every((rule) => matchFilter(row, rule)),
      )
    }

    // 排序
    if (currentView.sort && currentView.sort.length > 0) {
      result.sort((a, b) => {
        for (const rule of currentView.sort!) {
          const va = a[rule.columnId as keyof TData]
          const vb = b[rule.columnId as keyof TData]
          const cmp = compareValues(va, vb)
          if (cmp !== 0) {
            return rule.direction === 'asc' ? cmp : -cmp
          }
        }
        return 0
      })
    }

    return result
  }

  /** 简单过滤匹配 */
  function matchFilter(row: TData, rule: FilterRule): boolean {
    const value = row[rule.columnId as keyof TData]
    const fv = rule.value

    switch (rule.operator) {
      case 'equals': return value === fv
      case 'not-equals': return value !== fv
      case 'contains': return String(value).includes(String(fv))
      case 'not-contains': return !String(value).includes(String(fv))
      case 'starts-with': return String(value).startsWith(String(fv))
      case 'ends-with': return String(value).endsWith(String(fv))
      case 'gt': return Number(value) > Number(fv)
      case 'gte': return Number(value) >= Number(fv)
      case 'lt': return Number(value) < Number(fv)
      case 'lte': return Number(value) <= Number(fv)
      case 'empty': return value == null || value === ''
      case 'not-empty': return value != null && value !== ''
      default: return true
    }
  }

  /** 简单值比较 */
  function compareValues(a: unknown, b: unknown): number {
    if (typeof a === 'number' && typeof b === 'number') return a - b
    if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b)
    return 0
  }

  // ═══════════════════════════════════════════════════════════════
  // 公共 API
  // ═══════════════════════════════════════════════════════════════

  const engine: GridEngine<TData> = {
    // ── 数据操作 ──

    getRows(): TData[] {
      return getComputedRows()
    },

    async addRow(row: Partial<TData>): Promise<TData> {
      if (options.dataMutator?.addRow) {
        const created = await options.dataMutator.addRow(row)
        rows.push(created)
        notifyAll()
        return created
      }
      const newRow = { ...row } as TData
      rows.push(newRow)
      if (_status.type === 'empty') {
        setStatus({ type: 'ready', rows: [...rows] as unknown[] })
      }
      notifyAll()
      return newRow
    },

    async updateRow(id: string, changes: Partial<TData>): Promise<TData> {
      if (options.dataMutator?.updateRow) {
        const updated = await options.dataMutator.updateRow(id, changes)
        const idx = rows.findIndex((r) => String(r[pk as keyof TData]) === id)
        if (idx === -1) throw new Error(`Row with id "${id}" not found`)
        rows[idx] = updated
        notifyAll()
        return updated
      }
      const idx = rows.findIndex((r) => String(r[pk as keyof TData]) === id)
      if (idx === -1) throw new Error(`Row with id "${id}" not found`)
      rows[idx] = { ...rows[idx], ...changes } as TData
      notifyAll()
      return rows[idx]
    },

    async deleteRow(id: string): Promise<void> {
      if (options.dataMutator?.deleteRow) {
        await options.dataMutator.deleteRow(id)
      }
      const idx = rows.findIndex((r) => String(r[pk as keyof TData]) === id)
      if (idx !== -1) {
        rows.splice(idx, 1)
        if (rows.length === 0) {
          setStatus({ type: 'empty', message: '暂无数据' })
        }
        notifyAll()
      }
    },

    // ── 列操作 ──

    addColumn(column: ColumnSchema): void {
      if (schema.columns.some((c) => c.id === column.id)) {
        throw new Error(`Column "${column.id}" already exists`)
      }
      schema.columns.push(column)
      notifyAll()
    },

    moveColumn(columnId: string, toIndex: number): void {
      const idx = schema.columns.findIndex((c) => c.id === columnId)
      if (idx === -1) return
      const [col] = schema.columns.splice(idx, 1)
      schema.columns.splice(toIndex, 0, col)
      notifyAll()
    },

    hideColumn(columnId: string): void {
      if (!currentView.hiddenColumns) currentView.hiddenColumns = []
      if (!currentView.hiddenColumns.includes(columnId)) {
        currentView.hiddenColumns.push(columnId)
        notifyAll()
      }
    },

    showColumn(columnId: string): void {
      if (currentView.hiddenColumns) {
        currentView.hiddenColumns = currentView.hiddenColumns.filter((id) => id !== columnId)
        notifyAll()
      }
    },

    // ── 视图操作 ──

    setView(viewId: string): void {
      const view = schema.views.find((v) => v.id === viewId)
      if (!view) {
        throw new Error(`View "${viewId}" not found in schema`)
      }
      currentViewIndex = schema.views.indexOf(view)
      currentView = { ...view }
      notifyAll()
    },

    getCurrentView(): ViewSchema {
      return currentView
    },

    updateCurrentView(partial: Partial<ViewSchema>): void {
      currentView = { ...currentView, ...partial }
      notifyAll()
    },

    // ── 查询操作 ──

    sort(rules: SortRule[]): void {
      currentView.sort = rules
      notifyAll()
    },

    filter(rules: FilterRule[]): void {
      currentView.filter = rules
      notifyAll()
    },

    group(rules: GroupRule[]): void {
      currentView.group = rules
      notifyAll()
    },

    // ── 加载状态 ──

    get status(): GridStatus {
      return _status
    },

    async reload(): Promise<void> {
      await doFetch()
    },

    // ── 事件订阅 ──

    subscribe(listener: (r: TData[]) => void): () => void {
      subscribers.add(listener)
      return () => {
        subscribers.delete(listener)
      }
    },
  }

  // ── 初始化：自动执行首次 dataFetcher ──

  // ponytail: useGridEngine Hook 触发首次加载，Engine 构造时不自动 fetch
  // 避免在测试中产生意外的异步行为

  return engine
}
