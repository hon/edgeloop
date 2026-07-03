/**
 * Grid Engine 核心类型定义。
 *
 * 本文件定义 Grid Engine 的所有对外类型、接口和类型别名。
 * 业务代码通过这些类型声明 Grid 结构，不直接接触 TanStack 或任何 UI 引擎细节。
 *
 * @see {@link ../../../../openspec/specs/global/grid-engine-architecture.md}
 * @packageDocumentation
 */

import type React from 'react'

// ═══════════════════════════════════════════════════════════════════
// 基础辅助类型
// ═══════════════════════════════════════════════════════════════════

/**
 * 列类型名称。
 *
 * 内建类型由 Grid Engine 自动注册，业务代码也可通过
 * {@link registerColumnType} 注册自定义类型名（string 扩展）。
 */
export type ColumnTypeName =
  | 'text'
  | 'number'
  | 'price'
  | 'percent'
  | 'date'
  | 'datetime'
  | 'select'
  | 'multi-select'
  | 'checkbox'
  | 'rating'
  | 'emotion'
  | 'symbol'
  | 'direction'
  | 'tag'
  | 'markdown'
  | 'screenshot'
  | 'link'
  | 'formula'
  | (string & {}) // 允许自定义扩展名，同时保留 autocomplete 建议

// ═══════════════════════════════════════════════════════════════════
// ColumnSchema — 列定义
// ═══════════════════════════════════════════════════════════════════

/**
 * EdgeLoop 自有列描述。
 *
 * 业务代码声明「这一列是什么，显示什么标题」，
 * 引擎通过 {@link ColumnTypeRegistry} 查找对应的 Renderer/Editor/Formatter/Validator。
 */
export interface ColumnSchema {
  /** 列唯一标识（对应数据字段名或虚拟列名） */
  id: string
  /** 列显示标题 */
  title: string
  /** 列类型 — 决定使用哪个 Renderer/Editor/Formatter/Validator */
  type: ColumnTypeName
  /** 默认列宽（px） */
  width?: number
  /** 最小列宽（px），默认 50 */
  minWidth?: number
  /** 最大列宽（px），默认 500 */
  maxWidth?: number
  /** 是否可排序，默认 true */
  sortable?: boolean
  /** 是否可过滤，默认 true */
  filterable?: boolean
  /** 是否可编辑，默认 false */
  editable?: boolean
  /** 对齐方式，默认 'left' */
  align?: 'left' | 'center' | 'right'
  /**
   * 所属列组 ID。
   *
   * 同一逻辑组的列使用相同的 `groupId`，在表头渲染为嵌套标题。
   * 不设则该列独立平铺。
   * {@link groupTitle} 为组的显示标题，仅在组内首个列上设置即可。
   */
  groupId?: string
  /**
   * 列组显示标题。
   *
   * 仅在 `groupId` 相同的首个列上设置有效，作为嵌套表头的标题文本。
   * 同一组其他列无需重复设置。若未设 `groupId` 则此字段无效。
   */
  groupTitle?: string
  /** 列级校验规则（按顺序执行） */
  validators?: ValidatorConfig[]
  /** 列级格式化选项（覆盖类型的默认 Formatter 配置） */
  formatOptions?: Record<string, unknown>
  /** 列说明文字 — 表头 hover 时显示工具提示 */
  description?: string
}

// ═══════════════════════════════════════════════════════════════════
// ViewSchema — 视图定义
// ═══════════════════════════════════════════════════════════════════

/** 视图类型 */
export type ViewType = 'table' | 'board' | 'calendar' | 'gallery' | 'timeline'

/**
 * 一个 Grid 可以有多个视图，每个视图定义不同的展示方式、
 * 排序/过滤/分组规则，以及隐藏哪些列。
 *
 * View 不改变底层数据，只改变数据的呈现方式。
 */
export interface ViewSchema {
  /** 视图唯一标识（在此 Grid 内唯一） */
  id: string
  /** 视图显示名称 */
  name: string
  /** 视图类型 */
  type: ViewType
  /** 排序规则 */
  sort?: SortRule[]
  /** 过滤规则 */
  filter?: FilterRule[]
  /** 分组规则 */
  group?: GroupRule[]
  /**
   * 隐藏的列 ID 列表。
   *
   * 列可见性仅在 View 层控制，ColumnSchema 层不做隐藏标记。
   */
  hiddenColumns?: string[]
  /** 视图特定配置（如 Board 的分组字段、Calendar 的日期字段） */
  config?: Record<string, unknown>
}

// ═══════════════════════════════════════════════════════════════════
// 排序 / 过滤 / 分组规则
// ═══════════════════════════════════════════════════════════════════

/** 排序规则 */
export interface SortRule {
  /** 排序列 ID */
  columnId: string
  /** 排序方向 */
  direction: 'asc' | 'desc'
}

/** 过滤操作符 */
export type FilterOperator =
  | 'equals'
  | 'not-equals'
  | 'contains'
  | 'not-contains'
  | 'starts-with'
  | 'ends-with'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'
  | 'in'
  | 'not-in'
  | 'empty'
  | 'not-empty'

/** 过滤规则 */
export interface FilterRule {
  /** 过滤列 ID */
  columnId: string
  /** 过滤操作符 */
  operator: FilterOperator
  /** 过滤值 */
  value: unknown
}

/** 分组规则 */
export interface GroupRule {
  /** 分组列 ID */
  columnId: string
}

// ═══════════════════════════════════════════════════════════════════
// GridSchema — 网格描述
// ═══════════════════════════════════════════════════════════════════

/**
 * 描述一个完整的 Grid 实例。
 *
 * 一个 Grid = 一个业务实体（如 Trade Log）。
 * 业务代码通过声明 GridSchema 来定义 Grid 的结构和行为，
 * 不直接接触 TanStack 或任何 UI 引擎细节。
 *
 * @typeParam TData - 行数据类型，默认为 `Record<string, unknown>`
 */
export interface GridSchema<TData = Record<string, unknown>> {
  /** 网格唯一标识，如 'trade-log'、'checklist' */
  id: string
  /** 网格显示名称 */
  name: string
  /** 列定义列表 */
  columns: ColumnSchema[]
  /** 默认视图列表（至少一个） */
  views: ViewSchema[]
}

// ═══════════════════════════════════════════════════════════════════
// GridStatus — 状态联合类型
// ═══════════════════════════════════════════════════════════════════

/**
 * Grid 的四种生命周期状态。
 *
 * GridEngine 和 `useGridEngine` Hook 通过此 discriminated union
 * 暴露状态，不使用分离的 `isLoading` / `error` 字段。
 */
export type GridStatus =
  | { type: 'loading' }
  | { type: 'error'; error: Error; retry: () => void }
  | { type: 'empty'; message?: string }
  | { type: 'ready'; rows: unknown[] }

// ═══════════════════════════════════════════════════════════════════
// 校验相关类型
// ═══════════════════════════════════════════════════════════════════

/** 校验配置 */
export interface ValidatorConfig {
  /** 校验器标识 */
  rule: string
  /** 校验器参数 */
  params?: Record<string, unknown>
  /** 校验失败时的错误消息 */
  message?: string
}

/** 校验结果 */
export interface ValidationResult {
  /** 是否通过校验 */
  valid: boolean
  /** 校验错误列表 */
  errors: ValidationError[]
}

/** 校验错误 */
export interface ValidationError {
  /** 列 ID */
  columnId: string
  /** 行索引 */
  rowIndex: number
  /** 校验规则标识 */
  rule: string
  /** 错误消息 */
  message: string
}

// ═══════════════════════════════════════════════════════════════════
// ColumnType 定义 — Renderer / Editor / Formatter / Sorter / FilterMatcher
// ═══════════════════════════════════════════════════════════════════

/**
 * Cell 渲染器 — 给定值和行数据，返回 ReactNode。
 *
 * @param value - Cell 的当前值
 * @param row - 当前行的完整数据
 * @param column - 当前列的 ColumnSchema
 * @returns React 可渲染节点
 */
export type CellRenderer<TValue = unknown> = (
  value: TValue,
  row: Record<string, unknown>,
  column: ColumnSchema,
) => React.ReactNode

/**
 * Cell 编辑器 — 受控组件模式。
 *
 * @param props.value - 当前值
 * @param props.row - 当前行数据
 * @param props.column - 当前列定义
 * @param props.onChange - 值变更回调
 * @param props.onBlur - 失焦回调
 * @param props.onCancel - 取消编辑回调
 * @param props.autoFocus - 是否自动聚焦
 * @returns React 可渲染编辑器节点
 */
export type CellEditor<TValue = unknown> = (props: {
  value: TValue
  row: Record<string, unknown>
  column: ColumnSchema
  onChange: (newValue: TValue) => void
  onBlur: () => void
  onCancel: () => void
  autoFocus?: boolean
}) => React.ReactNode

/**
 * Cell 格式化 — 原始值 → 显示文本。
 *
 * @param value - Cell 原始值
 * @param options - 格式化选项（来自 ColumnSchema.formatOptions）
 * @returns 格式化后的显示文本
 */
export type CellFormatter<TValue = unknown> = (
  value: TValue,
  options?: Record<string, unknown>,
) => string

/**
 * Cell 排序比较器。
 *
 * @param a - 值 A
 * @param b - 值 B
 * @returns 负数表示 a < b，0 表示相等，正数表示 a > b
 */
export type CellSorter<TValue = unknown> = (a: TValue, b: TValue) => number

/**
 * Cell 过滤匹配器。
 *
 * @param value - Cell 值
 * @param filter - 过滤规则
 * @returns 是否匹配过滤条件
 */
export type CellFilterMatcher<TValue = unknown> = (
  value: TValue,
  filter: FilterRule,
) => boolean

/**
 * 列类型注册条目。
 *
 * 每种列类型通过注册提供 6 项能力：
 * Renderer / Editor / Formatter / Validator / Sorter / FilterMatcher。
 *
 * @typeParam TValue - 该列类型对应的 JS 值类型
 */
export interface ColumnTypeDefinition<TValue = unknown> {
  /** 类型名称 */
  type: ColumnTypeName
  /** 渲染器 */
  renderer: CellRenderer<TValue>
  /** 编辑器 */
  editor: CellEditor<TValue>
  /** 格式化函数 */
  formatter: CellFormatter<TValue>
  /** 默认校验规则集 */
  defaultValidators?: ValidatorConfig[]
  /** 排序比较器 */
  sorter?: CellSorter<TValue>
  /** 过滤匹配器 */
  filterMatcher?: CellFilterMatcher<TValue>
}

// ═══════════════════════════════════════════════════════════════════
// GridEngine — 引擎接口
// ═══════════════════════════════════════════════════════════════════

/**
 * Grid Engine 配置选项。
 *
 * @typeParam TData - 行数据类型
 */
export interface GridEngineOptions<TData> {
  /**
   * 数据获取函数 — 通过 orchestrator API 拉取初始/全量数据。
   *
   * @returns 行数据数组
   */
  dataFetcher: () => Promise<TData[]>
  /** 数据变更函数 — 写操作通过 orchestrator API 持久化 */
  dataMutator?: {
    /** 添加行 */
    addRow?: (row: Partial<TData>) => Promise<TData>
    /** 更新行 */
    updateRow?: (id: string, changes: Partial<TData>) => Promise<TData>
    /** 删除行 */
    deleteRow?: (id: string) => Promise<void>
  }
  /** 主键字段名，默认 'id' */
  primaryKey?: string
  /**
   * 是否启用乐观更新，默认 false。
   *
   * @remarks
   * ⚠️ 待细化 — 乐观更新回滚需 Engine 内部保留操作前快照，
   * 当前仅描述行为期望，Phase 2 实施时细化。
   */
  optimistic?: boolean
}

/**
 * Grid Engine 实例接口。
 *
 * 业务代码的唯一入口。业务层永远不 import TanStack。
 *
 * @typeParam TData - 行数据类型
 */
export interface GridEngine<TData extends Record<string, unknown>> {
  // ── 数据操作 ──

  /** 获取所有行（当前视图过滤后） */
  getRows(): TData[]
  /**
   * 添加一行。
   *
   * @param row - 行数据（可部分）
   * @returns 完整的新行数据
   */
  addRow(row: Partial<TData>): Promise<TData>
  /**
   * 更新一行。
   *
   * @param id - 主键值
   * @param changes - 变更的字段
   * @returns 更新后的完整行数据
   * @throws 如果行不存在
   */
  updateRow(id: string, changes: Partial<TData>): Promise<TData>
  /**
   * 删除一行。
   *
   * @param id - 主键值
   */
  deleteRow(id: string): Promise<void>

  // ── 列操作 ──

  /**
   * 动态添加列。
   *
   * @param column - 列定义
   * @throws 如果 columnId 已存在
   */
  addColumn(column: ColumnSchema): void
  /** 移动列位置 */
  moveColumn(columnId: string, toIndex: number): void
  /** 在当前视图中隐藏列 */
  hideColumn(columnId: string): void
  /** 显示已隐藏的列 */
  showColumn(columnId: string): void

  // ── 视图操作 ──

  /**
   * 切换到指定视图。
   *
   * @param viewId - 视图 ID
   * @throws 如果 viewId 不存在于 schema.views
   */
  setView(viewId: string): void
  /** 获取当前视图定义 */
  getCurrentView(): ViewSchema
  /** 更新当前视图的排序/过滤/分组/隐藏列 */
  updateCurrentView(partial: Partial<ViewSchema>): void

  // ── 查询操作 ──

  /** 排序 */
  sort(rules: SortRule[]): void
  /** 过滤 */
  filter(rules: FilterRule[]): void
  /** 分组 */
  group(rules: GroupRule[]): void

  // ── 加载状态 ──

  /**
   * 当前网格状态（loading / error / empty / ready）。
   *
   * @see {@link GridStatus}
   */
  status: GridStatus
  /** 重新加载数据 */
  reload(): Promise<void>

  // ── 事件订阅 ──

  /**
   * 订阅数据变更。
   *
   * @param listener - 数据变更回调
   * @returns 取消订阅函数
   */
  subscribe(listener: (rows: TData[]) => void): () => void
}
