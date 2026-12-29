# EdgeLoop Grid Engine Architecture

> **版本：** v2.5
> **作者：** EdgeLoop
> **状态：** Active — Phase 4 已完成
> **前身：** `openspec/changes/archive/2026-06-28-grid-engine-architecture-v1/database-engine-architecture.md` (v0.1，已归档)
>
> **变更摘要（v2.4→v2.5）：** 增量向后兼容 — `ColumnSchema` 新增 `groupId` / `groupTitle` 可选字段，用于声明列的逻辑分组关系；`TanStackAdapter` 支持按 `groupId` 合并相邻连续列为嵌套 `ColumnDef`（多级表头），未设 `groupId` 的列保持原有的平铺行为。
>
> **变更摘要（v2.3→v2.4）：** 实施同步 — Phase 3 TableView 组件落地，`shared--grid-engine--table-view` 变更归档；Phase 4 启动。
>
> **变更摘要（v2.2→v2.3）：** 实施同步 — Phase 1 和 Phase 2 核心实施完成（核心类型 + Registry + Adapter + GridEngine + `useGridEngine`/`useGridView` Hooks）；9 种内建列类型注册完成；chart-engine 更名为 fcharts。
>
> **变更摘要（v2.1→v2.2）：** 评审修正 — 实时行情 Grid 降级为未来设计（移除 Askturret Grid 硬绑定）；统一 `GridStatus` discriminated union 替代 `isLoading`/`loadError`；删除 `ColumnSchema.hid`，列可见性仅由 `ViewSchema.hiddenColumns` 控制；删除 `GridSchema.initialData`；乐观更新标注待细化；A11y 提前至 Phase 4 内建；TanStack Table 锁定 v8。
>
> **变更摘要（v2.0→v2.1）：** Grid Engine 从 `src/shared/ui/` 内嵌组件提升为独立包 `src/shared/grid-engine/`，与通用组件库（`shared/ui`）并列，为未来独立 npm 发布做准备。包名从 `@hon/edgeloop-shared-ui/grid-engine` 改为 `@hon/edgeloop-grid-engine`。
>
> **变更摘要（v1→v2.0）：** 重新命名为 Grid Engine；补齐核心 TypeScript 接口；明确数据流经由 orchestrator API；扩展渲染器/编辑器/校验器设计；新增 React 集成模式、错误与加载状态、可访问性规范。

---

## 1. 问题域划分：两个 Grid，两条线

EdgeLoop 中所有「表格/网格」场景按性能特征分为两类：

### 实时行情 Grid

| 维度 | 说明 |
|------|------|
| **引擎** | 待定 — 高频刷新场景需独立的虚拟滚动方案（Worker + WASM 候选），**不做 Phase 2 交付内容** |
| **场景** | Watchlist、Order Book、Tick 数据（未来） |
| **特征** | 高频刷新（毫秒级）、虚拟滚动、Cell 高频更新、自适应性能降级 |
| **状态** | 📋 未来设计 — 待实盘行情链路跑通后，基于真实性能数据选型 |

> **当前阶段不选型、不实现。** 待 `ws-subscription`（Phase 3）上线、实时行情吞吐量数据可用后，再评估是否需要专用 Grid 引擎及具体选型。

### 数据管理 Grid

| 维度 | 说明 |
|------|------|
| **引擎** | TanStack Table v8（`@tanstack/react-table` ^8.x）— 纯 headless Table Engine（排序/过滤/分组/分页） |
| **场景** | 交易日志、交易复盘、Checklist、Knowledge Base、Strategy Library、Prompt Library |
| **特征** | 自定义列、多字段类型、行编辑、排序/过滤/分组、多 View（Table/Board/Calendar/Gallery） |
| **抽象层** | **EdgeLoop Grid Engine** — 在 TanStack 之上的自有 Schema/Registry/Adapter 层 |

> **核心原则**：两类 Grid 永远独立演进，不共享 Schema、不共享状态。当前 Phase 2 仅交付数据管理 Grid；实时行情 Grid 为未来设计，届时直接消费 WebSocket 数据流。

---

## 2. 为什么需要 Grid Engine

直接使用 TanStack Table 的问题：

```tsx
// ❌ 业务层直接构造 TanStack Column — 换引擎 = 全量重写
const columns = columnHelper.accessor('symbol', { ... })
const columns = columnHelper.accessor('entry', { ... })
```

TanStack 只是 Table Engine，不是 EdgeLoop 的 Grid Engine。业务层需要的是：

```tsx
// ✅ 业务层声明列意图 — 引擎负责渲染
const columns: ColumnSchema[] = [
  { id: 'symbol',   title: 'Symbol',   type: 'symbol',   width: 120 },
  { id: 'entry',    title: 'Entry',    type: 'price' },
  { id: 'review',   title: 'Review',   type: 'markdown' },
]
```

**Grid Engine 提供的价值：**

| 能力 | TanStack 原生 | 加上 Grid Engine |
|------|:---:|:---:|
| 换 Grid 引擎 | 全量重写 | 只换 Adapter |
| 注册新列类型（如 `emotion`） | 每次手写 render cell | `registerColumnType({ type: 'emotion', ... })` |
| 新 View（Board/Calendar/Timeline） | 从头写 | View 复用 Schema |
| 列级校验 | 手写 | 内建 Validator 管道 |
| 格式化（数字/日期/百分比） | 手写 cell formatter | Registry 统一管理 |

---

## 3. 在 EdgeLoop 架构中的定位

Grid Engine 是**独立的前端大型组件包**，与通用组件库 `shared/ui` 并列于 `shared/` 下，为未来独立 npm 发布预留空间：

```
┌──────────────────────────────────────────────────────────┐
│  apps / 应用层                                            │
│  Dashboard · Admin · Scanner · ...                       │
│                                                          │
│  ┌──────────────────────┐  ┌────────────────────────┐   │
│  │  shared/grid-engine  │  │  shared/ui              │   │
│  │  (独立大型组件)       │  │  (通用组件库)            │   │
│  │                      │  │                          │   │
│  │  schema/ registry/   │  │  components/             │   │
│  │  engine/ adapters/   │  │  (MarketSelector, ...)   │   │
│  │  hooks/ views/       │  │  hooks/ (useApiCall)     │   │
│  │                      │  │  utils/ (withRetry)      │   │
│  │  📋 fcharts/         │  │                          │   │
│  │  (未来，TradingView   │  │                          │   │
│  │   类图表组件)         │  │                          │   │
│  └──────────────────────┘  └────────────────────────┘   │
├──────────────────────────────────────────────────────────┤
│  ai-orchestrator / 编排层  (Fastify HTTP API)            │
├──────────────────────────────────────────────────────────┤
│  services / strategy-signal / trading-engine / ...       │
├──────────────────────────────────────────────────────────┤
│  market-interface / data-storage  (PG + TimescaleDB)     │
└──────────────────────────────────────────────────────────┘
```

### 3.1 `shared/` 下的两种 UI 资产

| | 通用组件库 (`shared/ui`) | 独立大型组件 (`shared/grid-engine`) |
|------|------|------|
| **定位** | 细粒度、高复用、无独立发布需求 | 规模大、自成体系、未来可能独立 npm 发布 |
| **发布** | 随项目 workspace 一起 | 独立 `package.json`，独立版本号，独立 changelog |
| **依赖方向** | 被一切引用 | 可依赖 `shared/ui`，不反向 |
| **示例** | `MarketSelector`、`RulePicker`、`useApiCall` | Grid Engine、fcharts（未来） |

**依赖规则：**
- Grid Engine **不直接** import `market-interface`、`data-storage`、PG 连接
- Grid Engine 通过 **orchestrator HTTP API** 获取/写入数据
- 业务 app（如 Dashboard）通过 Grid Engine API 声明 Schema 和操作数据
- Grid Engine 内部可以使用 `@hon/edgeloop-shared-ui` 的通用组件（如 Button、Dialog）

**包名：** `@hon/edgeloop-grid-engine`（独立 workspace package）

---

## 4. 整体架构

```
Application (Dashboard / Admin)
    │
    ▼
┌─────────────────────────────────────┐
│           Grid Engine API           │  ← 业务代码唯一入口
│  getRows / addRow / deleteRow / ... │
└──────────────┬──────────────────────┘
               │
    ┌──────────┼──────────┐
    ▼          ▼          ▼
┌────────┐ ┌────────┐ ┌──────────────┐
│ Schema │ │Registry│ │ Query Engine  │
│ System │ │ System │ │ (sort/filter) │
└───┬────┘ └───┬────┘ └──────┬───────┘
    │          │              │
    └──────────┼──────────────┘
               ▼
┌─────────────────────────────────────┐
│            Adapter Layer            │
│  EdgeLoop Schema → TanStack Config  │
└──────────────┬──────────────────────┘
               ▼
┌─────────────────────────────────────┐
│         TanStack Table              │
│  (headless — 不直接渲染 DOM)         │
└──────────────┬──────────────────────┘
               ▼
┌─────────────────────────────────────┐
│           View Layer                │
│  TableView / BoardView / ...        │
└─────────────────────────────────────┘
               │
               ▼
     shadcn/ui 基础组件
  (Button / Input / Dialog / Popover / ...)
```

---

## 5. 源代码目录结构

```
src/shared/grid-engine/
├── package.json              # @hon/edgeloop-grid-engine（独立 workspace package）
├── tsconfig.json             # TypeScript 配置
├── vitest.config.ts          # 测试配置
├── README.md                 # 快速开始 + API 概览
│
├── src/
│   ├── index.ts              # 桶导出（Grid Engine 公共 API）
│   ├── types.ts              # 核心类型定义
│   │
│   ├── schema/
│   │   ├── GridSchema.ts     # 网格定义（id, name, columns, views）
│   │   ├── ColumnSchema.ts   # 列定义（id, title, type, width, ...）
│   │   └── ViewSchema.ts     # 视图定义（type, sort, filter, group, hidden columns）
│   │
│   ├── registry/
│   │   ├── ColumnTypeRegistry.ts # 列类型注册中心（Renderer/Editor/Formatter/Validator）
│   │   ├── default-types.ts      # 内建列类型（text, number, price, date, select, checkbox, ...）
│   │   └── types.ts              # Registry 相关类型
│   │
│   ├── engine/
│   │   ├── GridEngine.ts     # 核心引擎（状态管理 + API 调度）
│   │   └── QueryEngine.ts    # 前端排序/过滤/分组计算
│   │
│   ├── adapters/
│   │   └── TanStackAdapter.ts    # ColumnSchema → TanStack ColumnDef 转换
│   │
│   ├── hooks/
│   │   ├── useGridEngine.ts      # 主 Hook：绑定 Grid Engine 到 React 组件
│   │   └── useGridView.ts        # View Hook：切换视图、管理视图状态
│   │
│   ├── views/
│   │   ├── TableView.tsx         # 表格视图
│   │   ├── BoardView.tsx         # 看板视图（Kanban）
│   │   ├── CalendarView.tsx      # 日历视图
│   │   ├── GalleryView.tsx       # 画廊/卡片视图
│   │   └── TimelineView.tsx      # 时间线视图
│   │
│   ├── components/
│   │   ├── cells/
│   │   │   ├── CellRenderer.tsx  # Cell 渲染调度器（查 Registry → 渲染）
│   │   │   └── CellEditor.tsx    # Cell 编辑调度器（查 Registry → 编辑器）
│   │   ├── GridToolbar.tsx       # 工具栏（搜索/过滤/新建/导出）
│   │   ├── GridHeader.tsx        # 表头（排序/列宽拖拽/列顺序拖拽）
│   │   └── GridPagination.tsx     # 分页控件
│   │
│   └── utils/
│       ├── formatters.ts         # 通用格式化函数（price, percent, date）
│       └── validators.ts         # 通用校验函数（required, positive, ...）
│
└── test/
    ├── setup.ts                  # 测试环境配置
    ├── schema/                   # Schema 层单元测试
    ├── registry/                 # Registry 层单元测试
    ├── engine/                   # Engine 层集成测试
    └── views/                    # View 组件冒烟测试
```

---

## 6. 核心类型定义

### 6.1 GridSchema — 网格描述

```typescript
/**
 * 描述一个完整的 Grid 实例。一个 Grid = 一个业务实体（如 Trade Log）。
 * 业务代码通过声明 GridSchema 来定义 Grid 的结构和行为，
 * 不直接接触 TanStack 或任何 UI 引擎细节。
 */
interface GridSchema<TData = Record<string, unknown>> {
  /** 网格唯一标识，如 'trade-log'、'checklist' */
  id: string
  /** 网格显示名称 */
  name: string
  /** 列定义列表 */
  columns: ColumnSchema[]
  /** 默认视图列表（至少一个） */
  views: ViewSchema[]
}
```

### 6.2 ColumnSchema — 列定义

```typescript
/**
 * EdgeLoop 自有列描述。业务代码声明"这一列是什么，显示什么标题"，
 * 引擎通过 registry 查找对应的 Renderer/Editor/Formatter/Validator。
 */
interface ColumnSchema {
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
   * 需保证同组列在数组中**相邻**且连续（中间无未分组列），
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
}

/**
 * 内建列类型名称。业务代码可使用这些预置类型，
 * 也可通过 registerColumnType() 注册自定义类型。
 */
type ColumnTypeName =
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
  | (string & {}) // 允许自定义扩展名
```

### 6.3 ViewSchema — 视图定义

```typescript
/**
 * 一个 Grid 可以有多个视图，每个视图定义不同的展示方式、
 * 排序/过滤/分组规则，以及隐藏哪些列。
 * View 不改变底层数据，只改变数据的呈现方式。
 */
interface ViewSchema {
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
  /** 隐藏的列 ID 列表。列可见性仅在 View 层控制，ColumnSchema 层不做隐藏标记。 */
  hiddenColumns?: string[]
  /** 视图特定配置（如 Board 的分组字段、Calendar 的日期字段） */
  config?: Record<string, unknown>
}

type ViewType = 'table' | 'board' | 'calendar' | 'gallery' | 'timeline'

interface SortRule {
  columnId: string
  direction: 'asc' | 'desc'
}

interface FilterRule {
  columnId: string
  operator: FilterOperator
  value: unknown
}

type FilterOperator =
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

interface GroupRule {
  columnId: string
}
```

---

## 7. ColumnType Registry

### 7.1 设计理念

ColumnType Registry 是 Grid Engine 的**扩展中枢**。每种列类型通过注册提供 6 项能力：

| 能力 | 职责 | 输入 | 输出 |
|------|------|------|------|
| **Renderer** | 如何显示 Cell | `value, row, column` | `ReactNode` |
| **Editor** | 如何编辑 Cell | `value, row, column, onChange` | `ReactNode`（受控编辑器） |
| **Formatter** | 如何格式化值 | `value, options` | `string`（显示文本） |
| **Validator** | 值是否合法 | `value, rules` | `ValidationResult` |
| **Sorter** | 如何比较两个值 | `a, b` | `number`（-1/0/1） |
| **FilterMatcher** | 值是否匹配过滤条件 | `value, filter` | `boolean` |

### 7.2 类型定义

```typescript
/** 列类型注册条目 */
interface ColumnTypeDefinition<TValue = unknown> {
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

/** Cell 渲染器 — 给定值和行数据，返回 ReactNode */
type CellRenderer<TValue = unknown> = (
  value: TValue,
  row: Record<string, unknown>,
  column: ColumnSchema,
) => React.ReactNode

/** Cell 编辑器 — 受控组件模式 */
type CellEditor<TValue = unknown> = (props: {
  value: TValue
  row: Record<string, unknown>
  column: ColumnSchema
  onChange: (newValue: TValue) => void
  onBlur: () => void
  onCancel: () => void
  autoFocus?: boolean
}) => React.ReactNode

/** Cell 格式化 — 原始值 → 显示文本 */
type CellFormatter<TValue = unknown> = (
  value: TValue,
  options?: Record<string, unknown>,
) => string

/** Cell 排序比较器 */
type CellSorter<TValue = unknown> = (a: TValue, b: TValue) => number

/** Cell 过滤匹配器 */
type CellFilterMatcher<TValue = unknown> = (
  value: TValue,
  filter: FilterRule,
) => boolean

/** 校验配置 */
interface ValidatorConfig {
  /** 校验器标识 */
  rule: string
  /** 校验器参数 */
  params?: Record<string, unknown>
  /** 校验失败时的错误消息 */
  message?: string
}

/** 校验结果 */
interface ValidationResult {
  valid: boolean
  errors: ValidationError[]
}

interface ValidationError {
  columnId: string
  rowIndex: number
  rule: string
  message: string
}
```

### 7.3 注册示例

```typescript
import { registerColumnType } from '@hon/edgeloop-grid-engine'

registerColumnType({
  type: 'price',
  renderer: ({ value }) => (
    <span className={value >= 0 ? 'text-positive' : 'text-negative'}>
      {formatPrice(value, { decimals: 2 })}
    </span>
  ),
  editor: ({ value, onChange, onBlur }) => (
    <Input
      type="number"
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      onBlur={onBlur}
      autoFocus
    />
  ),
  formatter: (value, opts) =>
    formatPrice(value, { decimals: (opts?.decimals as number) ?? 2 }),
  defaultValidators: [
    { rule: 'required', message: '价格不能为空' },
    { rule: 'positive', message: '价格必须大于 0' },
  ],
  sorter: (a, b) => (a as number) - (b as number),
  filterMatcher: (value, filter) => {
    if (filter.operator === 'gt') return (value as number) > (filter.value as number)
    if (filter.operator === 'lt') return (value as number) < (filter.value as number)
    return true
  },
})

registerColumnType({
  type: 'emotion',
  renderer: ({ value }) => (
    <span title={value as string}>
      {emotionToEmoji(value as string)}
    </span>
  ),
  editor: ({ value, onChange }) => (
    <Select value={value as string} onValueChange={onChange}>
      <SelectItem value="happy">😊 满意</SelectItem>
      <SelectItem value="neutral">😐 中性</SelectItem>
      <SelectItem value="sad">😞 不满意</SelectItem>
      <SelectItem value="angry">😡 愤怒</SelectItem>
    </Select>
  ),
  formatter: (value) => emotionToEmoji(value as string),
})
```

### 7.4 Registry API

```typescript
/** 注册一个列类型 */
function registerColumnType(def: ColumnTypeDefinition): void

/** 获取已注册的列类型定义 */
function getColumnType(type: ColumnTypeName): ColumnTypeDefinition | undefined

/** 获取所有已注册的列类型名称 */
function getRegisteredTypes(): ColumnTypeName[]

/** 检查某类型是否已注册 */
function isColumnTypeRegistered(type: ColumnTypeName): boolean
```

### 7.5 与 EdgeLoop 现有 Registry 体系的一致性

EdgeLoop 已有多个 Registry 遵循相同的注册-查询-扩展模式：

| Registry | 所在层 | 职责 |
|----------|--------|------|
| Indicator Registry | `strategy-signal` | 技术指标注册 |
| Factor Registry | `strategy-signal` | 合成因子注册 |
| Rule Registry | `strategy-signal` | 扫描规则注册 |
| Plugin Registry | `market-interface` | 数据源插件注册 |
| **ColumnType Registry** | `shared/grid-engine` | **列类型注册（NEW）** |

---

## 8. Grid Engine API

Grid Engine API 是业务代码的唯一入口。业务层永远不 import TanStack。

### 8.1 引擎创建

```typescript
/**
 * 创建一个 Grid Engine 实例。
 *
 * @param schema - 网格描述（列定义 + 默认视图）
 * @param options - 引擎配置
 * @returns GridEngine 实例
 *
 * @example
 * ```ts
 * const engine = createGridEngine(schema, {
 *   dataFetcher: () => api.getTradeLogs(),
 *   dataMutator: {
 *     addRow: (row) => api.addTradeLog(row),
 *     deleteRow: (id) => api.deleteTradeLog(id),
 *     updateRow: (id, row) => api.updateTradeLog(id, row),
 *   },
 * })
 * ```
 */
function createGridEngine<TData extends Record<string, unknown>>(
  schema: GridSchema<TData>,
  options: GridEngineOptions<TData>,
): GridEngine<TData>

interface GridEngineOptions<TData> {
  /** 数据获取函数 — 通过 orchestrator API 拉取初始/全量数据 */
  dataFetcher: () => Promise<TData[]>
  /** 数据变更函数 — 写操作通过 orchestrator API 持久化 */
  dataMutator?: {
    addRow?: (row: Partial<TData>) => Promise<TData>
    updateRow?: (id: string, changes: Partial<TData>) => Promise<TData>
    deleteRow?: (id: string) => Promise<void>
  }
  /** 主键字段名，默认 'id' */
  primaryKey?: string
  /** 是否启用乐观更新，默认 false */
  optimistic?: boolean
}
```

### 8.2 引擎实例接口

```typescript
interface GridEngine<TData extends Record<string, unknown>> {
  // ── 数据操作 ──
  /** 获取所有行（当前视图过滤后） */
  getRows(): TData[]
  /** 添加一行 */
  addRow(row: Partial<TData>): Promise<TData>
  /** 更新一行 */
  updateRow(id: string, changes: Partial<TData>): Promise<TData>
  /** 删除一行 */
  deleteRow(id: string): Promise<void>

  // ── 列操作 ──
  /** 添加列 */
  addColumn(column: ColumnSchema): void
  /** 移动列位置 */
  moveColumn(columnId: string, toIndex: number): void
  /** 隐藏列 */
  hideColumn(columnId: string): void
  /** 显示已隐藏的列 */
  showColumn(columnId: string): void

  // ── 视图操作 ──
  /** 切换当前视图 */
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
  /** 当前网格状态（loading / error / empty / ready — 见 §13 GridStatus） */
  status: GridStatus
  /** 重新加载数据 */
  reload(): Promise<void>

  // ── 事件订阅 ──
  /** 订阅数据变更 */
  subscribe(listener: (rows: TData[]) => void): () => void
}
```

---

## 9. TanStack Adapter

Adapter 负责将 EdgeLoop ColumnSchema 转换为 TanStack ColumnDef。

```typescript
import {
  createColumnHelper,
  type ColumnDef,
} from '@tanstack/react-table'

/**
 * 将 EdgeLoop ColumnSchema 数组转换为 TanStack ColumnDef 数组。
 * 这是 Grid Engine 内部实现细节，业务代码不应直接调用。
 *
 * 支持按 {@link ColumnSchema.groupId} 合并连续列为嵌套 ColumnDef（多级表头）；
 * 未设 `groupId` 的列保持原有平铺行为。实现细节见 `TanStackAdapter.ts`。
 *
 * @param columns - EdgeLoop 列定义
 * @param columnHelper - TanStack ColumnHelper 实例
 * @returns TanStack ColumnDef 数组
 *
 * @internal
 */
function createTanStackColumns<TData extends Record<string, unknown>>(
  columns: ColumnSchema[],
  columnHelper: ReturnType<typeof createColumnHelper<TData>>,
): ColumnDef<TData, unknown>[] {
  return columns.map((col) => {
      const typeDef = getColumnType(col.type)

      return columnHelper.accessor(col.id as keyof TData, {
        id: col.id,
        header: () => col.title,
        // Cell 渲染 → 委托给 ColumnTypeRegistry
        cell: (info) => {
          const value = info.getValue()
          if (typeDef?.renderer) {
            return typeDef.renderer(value, info.row.original, col)
          }
          return typeDef?.formatter
            ? typeDef.formatter(value, col.formatOptions)
            : String(value)
        },
        // 排序 → 委托给 ColumnTypeRegistry
        sortingFn: typeDef?.sorter
          ? (rowA, rowB, columnId) => {
              const a = rowA.getValue(columnId)
              const b = rowB.getValue(columnId)
              return typeDef.sorter!(a, b)
            }
          : 'alphanumeric',
        // 过滤 → 委托给 ColumnTypeRegistry
        filterFn: typeDef?.filterMatcher
          ? (row, columnId, filterValue) =>
              typeDef.filterMatcher!(row.getValue(columnId), filterValue)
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
    })
}
```

**未来换引擎**（如 TanStack → AG Grid）只需写新的 `AGGridAdapter`，业务层代码和 ColumnSchema 定义无需修改。

---

## 10. 数据流模型

```
┌──────────────────────────────────────────────────────────┐
│                        Dashboard App                     │
│                                                          │
│  useGridEngine(schema, {                                 │
│      dataFetcher: () => orchAPI.getTradeLogs(),          │
│      dataMutator: {                                      │
│          addRow: (r) => orchAPI.addTradeLog(r),          │
│          ...                                             │
│      }                                                   │
│  })                                                      │
│       │                                                  │
│       ▼                                                  │
│  GridEngine (React state) ──→ TableView / BoardView      │
└───────────────────┬──────────────────────────────────────┘
                    │ HTTP (Bearer JWT)
                    ▼
┌──────────────────────────────────────────────────────────┐
│              ai-orchestrator (Fastify)                   │
│                                                          │
│  GET  /api/v1/trade-logs    → 查询                       │
│  POST /api/v1/trade-logs    → 新建                       │
│  PUT  /api/v1/trade-logs/:id → 更新                      │
│  DELETE /api/v1/trade-logs/:id → 删除                    │
└───────────────────┬──────────────────────────────────────┘
                    │ SQL
                    ▼
┌──────────────────────────────────────────────────────────┐
│              PG + TimescaleDB                            │
│              (data-storage / market-interface)           │
└──────────────────────────────────────────────────────────┘
```

**原则：**
- Grid Engine **不持有数据库连接**
- 读操作：`dataFetcher` → orchestrator API → `PgDataStore` → PG
- 写操作：`dataMutator` → orchestrator API → `PgWriter` → PG
- 排序/过滤/分组：优先前端计算（性能可接受的数据量），量大则通过 API 参数下推到 PG
- 前端缓存：`useGridEngine` 内部持有当前数据快照，`reload()` 触发全量刷新

---

## 11. View System

Grid Engine 不局限于 Table 视图。同一份数据可以通过不同 View 展示。

### 11.1 支持的视图类型

| View | 适用场景 | 实现方式 |
|------|---------|---------|
| **TableView** | 默认：交易日志、Checklist、Knowledge | TanStack Table + 虚拟滚动 |
| **BoardView** | 看板：按状态/阶段分组（如交易复盘按 emotion 分组） | 自建 Kanban 布局 + dnd-kit |
| **CalendarView** | 日历：按日期展示（如交易日志按日期铺开） | 自建日历布局 |
| **GalleryView** | 卡片：图片/截图为主（如 Knowledge 卡片展示） | CSS Grid + 卡片组件 |
| **TimelineView** | 时间线：按时间顺序展示事件（如交易时间线） | 自建时间线布局 |

### 11.2 View 切换

```typescript
// 业务代码只需切换 viewId
engine.setView('kanban')

// useGridView hook 自动切换到对应的 View 组件
function MyGrid() {
  const { currentView, rows } = useGridView(engine)

  switch (currentView.type) {
    case 'table':    return <TableView rows={rows} ... />
    case 'board':    return <BoardView rows={rows} ... />
    case 'calendar': return <CalendarView rows={rows} ... />
    case 'gallery':  return <GalleryView rows={rows} ... />
    case 'timeline': return <TimelineView rows={rows} ... />
  }
}
```

---

## 12. React 集成

### 12.1 主 Hook：`useGridEngine`

```typescript
/**
 * 在 React 组件中使用 Grid Engine。
 * 返回引擎实例、当前视图数据、加载/错误状态。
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
function useGridEngine<TData extends Record<string, unknown>>(
  schema: GridSchema<TData>,
  options: GridEngineOptions<TData>,
): UseGridEngineResult<TData>

interface UseGridEngineResult<TData> {
  engine: GridEngine<TData>
  rows: TData[]
  status: GridStatus
  reload: () => Promise<void>
}
```

### 12.2 View Hook：`useGridView`

```typescript
/**
 * 管理当前视图的排序/过滤/隐藏列状态。
 * 视图切换时自动应用该视图的预设规则。
 */
function useGridView<TData extends Record<string, unknown>>(
  engine: GridEngine<TData>,
): UseGridViewResult

interface UseGridViewResult {
  currentView: ViewSchema
  setView: (viewId: string) => void
  setSort: (rules: SortRule[]) => void
  setFilter: (rules: FilterRule[]) => void
  toggleColumn: (columnId: string) => void
}
```

### 12.3 性能优化策略

| 场景 | 策略 |
|------|------|
| Cell 高频重渲染 | `React.memo` + 浅比较（Renderer 组件不随父组件渲染） |
| 大列表（>1000 行） | TanStack 虚拟滚动（仅在 TableView 中启用） |
| 编辑模式 | 按 Cell 粒度进入编辑状态，避免整行重渲染 |
| 排序/过滤 | `useMemo` 缓存计算结果 |
| Registry 查找 | O(1) Map 索引，不随渲染循环重复查找 |

---

## 13. 错误与加载状态

Grid Engine 强制规定三种状态的 UI 覆盖，不允许「静默空白」。

```typescript
/** Grid 组件必须处理的三种状态 */
type GridStatus =
  | { type: 'loading' }
  | { type: 'error'; error: Error; retry: () => void }
  | { type: 'empty'; message?: string }
  | { type: 'ready'; rows: unknown[] }
```

### 13.1 状态视图映射

| 状态 | 显示 | 行为 |
|------|------|------|
| `loading` | Skeleton Table（灰色占位行 × N） | 阻止用户操作，防止数据不一致 |
| `error` | ErrorBanner + 错误详情 + 重试按钮 | 点击重试调用 `engine.reload()` |
| `empty` | EmptyState（图标 + 提示文案 + 新建按钮） | 「暂无数据，点击新建第一条记录」 |
| `ready` | 正常 Grid 视图 | 正常交互 |

### 13.2 乐观更新与错误回滚

> ⚠️ **待细化**：乐观更新回滚需 Engine 内部保留操作前快照，当前仅描述行为期望，具体实现（快照粒度、回滚与并发操作的交互）在 Phase 2 实施时细化。

```typescript
// 当 optimistic: true 时，写操作先更新 UI，再调用 API
// API 失败时自动回滚 UI 到操作前状态
const engine = createGridEngine(schema, {
  dataMutator: { addRow: api.addRow },
  optimistic: true, // ← 启用乐观更新
})

try {
  await engine.addRow({ symbol: 'ALPACA:BTC/USD', direction: 'long' })
} catch (err) {
  // UI 已自动回滚到 API 调用前的状态
  // 向用户展示错误 toast
}
```

---

## 14. 可访问性（A11y）

Grid Engine 遵循 WCAG 2.1 AA 标准，确保键盘操作和屏幕阅读器支持。

### 14.1 键盘导航

| 快捷键 | 行为 |
|--------|------|
| `Tab` | 在可聚焦元素间移动（表头按钮 → 行 → 分页控件） |
| `↑` `↓` | 上下移动当前行焦点 |
| `←` `→` | 左右移动焦点 Cell |
| `Enter` | 进入编辑模式 / 确认编辑 |
| `Escape` | 退出编辑模式 / 取消编辑 |
| `Space` | 选中/取消选中 Checkbox Cell |
| `Home` | 跳转到第一行 |
| `End` | 跳转到最后一行 |

### 14.2 ARIA 标注

| 元素 | role | aria 属性 |
|------|------|----------|
| Grid 容器 | `role="grid"` | `aria-label`、`aria-rowcount` |
| 表头行 | `role="row"` | `aria-rowindex` |
| 表头 Cell | `role="columnheader"` | `aria-sort`（排序状态）、`aria-label` |
| 数据行 | `role="row"` | `aria-rowindex`、`aria-selected` |
| 数据 Cell | `role="gridcell"` | `aria-readonly`、`aria-editable` |
| 排序按钮 | `role="button"` | `aria-pressed` |
| 可编辑 Cell | `role="gridcell"` | `aria-readonly="false"` |

---

## 15. 实施计划（概要）

| 阶段 | 内容 | 依赖 | 状态 |
|------|------|------|------|
| **Phase 1** | 核心类型 + ColumnType Registry + TanStack Adapter | TanStack Table 安装 | ✅ 完成 |
| **Phase 2** | GridEngine 状态管理 + `useGridEngine` / `useGridView` Hook | Phase 1 | ✅ 完成 |
| **Phase 3** | TableView + 内建列类型（text/number/price/date/select/checkbox） | Phase 2 | ✅ 完成 |
| **Phase 4** | 编辑模式 + CellEditor 系统 + 校验管道 + 可访问性（键盘导航 + ARIA） | Phase 3 | ✅ 完成 |
| **Phase 5** | 多 View（Board/Calendar/Gallery/Timeline） | Phase 4 | ⏳ 待实施 |
| **Phase 6** | 乐观更新 + 错误回滚 | Phase 5 | ⏳ 待实施 |
| **Phase 7** | CSV 导出 + 列宽度/顺序持久化 + 性能优化 | Phase 5 | ⏳ 待实施 |

---

## 16. 总结

EdgeLoop Grid Engine 的核心设计理念：

```
Grid Schema
    ↓
ColumnType Registry
    ↓
Renderer / Editor / Formatter / Validator / Sorter / Filter
    ↓
Adapter（EdgeLoop Schema → TanStack）
    ↓
TanStack Table (headless)
    ↓
View Layer（Table / Board / Calendar / Gallery / Timeline）
```

**设计优势：**

- **业务层与 UI 引擎解耦** — 换 Grid 引擎只换 Adapter，业务代码不感知
- **字段能力可注册、可扩展** — 新增列类型只需一次 `registerColumnType()`，全局可用
- **与 EdgeLoop Registry 体系统一** — 风格一致，降低认知负担
- **数据流清晰** — 通过 orchestrator API 获取数据，不越层直连数据库
- **多视图支撑** — 同一 Schema 驱动 Table/Board/Calendar 多种视图
- **对标 Notion/Airtable 设计理念** — 面向交易员的灵活数据管理，而非传统 CRUD 表格
- **关注非功能需求** — 加载/错误/空状态全覆盖，键盘导航 + ARIA 标注
