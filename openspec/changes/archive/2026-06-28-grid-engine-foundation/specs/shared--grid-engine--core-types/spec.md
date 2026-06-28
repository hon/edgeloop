# Grid Engine 核心类型

> 对应源码: `src/shared/grid-engine/src/types.ts`
> 架构文档: `openspec/specs/global/grid-engine-architecture.md`

## ADDED Requirements

### Requirement: GridSchema 网格描述

系统 SHALL 提供 `GridSchema<TData>` 接口，描述一个完整的 Grid 实例。业务代码通过声明 GridSchema 定义 Grid 结构，不直接接触 TanStack 或 UI 引擎细节。

`GridSchema` MUST 包含：
- `id: string` — 网格唯一标识
- `name: string` — 网格显示名称
- `columns: ColumnSchema[]` — 列定义列表
- `views: ViewSchema[]` — 视图列表（至少一个）

`GridSchema` SHALL NOT 包含任何运行时数据（数据通过 `dataFetcher` 异步加载）。

#### Scenario: 声明交易日志 Grid

- **WHEN** 业务代码声明 `const schema: GridSchema = { id: 'trade-log', name: '交易日志', columns: [...], views: [...] }`
- **THEN** TypeScript 编译通过，GridEngine 可消费该 Schema

#### Scenario: views 为空数组

- **WHEN** `views` 为空数组 `[]`
- **THEN** `createGridEngine()` 抛出 `Error('GridSchema.views must contain at least one view')`

### Requirement: ColumnSchema 列定义

系统 SHALL 提供 `ColumnSchema` 接口，描述 Grid 中一列的定义。每列通过 `type` 字段关联 ColumnType Registry 中的 Renderer/Editor/Formatter/Validator。

`ColumnSchema` MUST 包含：
- `id: string` — 列唯一标识（对应数据字段名或虚拟列名）
- `title: string` — 列显示标题
- `type: ColumnTypeName` — 列类型，决定渲染器/编辑器/格式化器/校验器

`ColumnSchema` MAY 包含：
- `width?` / `minWidth?` / `maxWidth?` — 列宽约束
- `sortable?` / `filterable?` / `editable?` — 行为开关
- `align?` — 对齐方式
- `validators?` — 列级校验规则
- `formatOptions?` — 格式化配置

#### Scenario: 声明文本列

- **WHEN** 声明 `{ id: 'symbol', title: 'Symbol', type: 'text', width: 120 }`
- **THEN** ColumnSchema 类型检查通过

#### Scenario: 列类型使用未注册名称

- **WHEN** `type` 值不在内建类型列表且未通过 `registerColumnType()` 注册
- **THEN** Adapter 转换时该列回退到 `String(value)` 渲染（不抛错，允许渐进注册）

### Requirement: ViewSchema 视图定义

系统 SHALL 提供 `ViewSchema` 接口，描述 Grid 的一个视图。一个 Grid 可有多个视图，每个视图定义不同的展示方式、排序/过滤/分组规则。

`ViewSchema` MUST 包含：
- `id: string` — 在此 Grid 内唯一的视图 ID
- `name: string` — 视图显示名称
- `type: ViewType` — 视图类型（`'table' | 'board' | 'calendar' | 'gallery' | 'timeline'`）

`ViewSchema` MAY 包含：
- `sort?: SortRule[]` — 排序规则
- `filter?: FilterRule[]` — 过滤规则
- `group?: GroupRule[]` — 分组规则
- `hiddenColumns?: string[]` — 隐藏的列 ID 列表（**唯一**的列可见性控制点）
- `config?: Record<string, unknown>` — 视图特定配置

#### Scenario: 声明 Table 视图带排序

- **WHEN** 声明 `{ id: 'default', name: '默认', type: 'table', sort: [{ columnId: 'date', direction: 'desc' }] }`
- **THEN** 该视图将按 date 列降序排列

### Requirement: GridStatus 状态联合

系统 SHALL 提供 `GridStatus` discriminated union，覆盖 Grid 的四种生命周期状态：loading、error、empty、ready。

```typescript
type GridStatus =
  | { type: 'loading' }
  | { type: 'error'; error: Error; retry: () => void }
  | { type: 'empty'; message?: string }
  | { type: 'ready'; rows: unknown[] }
```

GridEngine 和 `useGridEngine` Hook SHALL 通过此类型暴露状态，不可使用独立的 `isLoading` / `error` 字段。

#### Scenario: 数据加载中

- **WHEN** `dataFetcher` 正在执行
- **THEN** `engine.status` 为 `{ type: 'loading' }`

#### Scenario: 数据加载失败

- **WHEN** `dataFetcher` reject 或 throw
- **THEN** `engine.status` 为 `{ type: 'error', error: Error, retry: () => void }`

#### Scenario: 数据为空

- **WHEN** `dataFetcher` 返回 `[]`
- **THEN** `engine.status` 为 `{ type: 'empty', message: string }`

#### Scenario: 数据就绪

- **WHEN** `dataFetcher` 返回非空数组
- **THEN** `engine.status` 为 `{ type: 'ready', rows: [...] }`

### Requirement: FilterRule 过滤规则

系统 SHALL 提供 `FilterRule` 接口，含 15 种 `FilterOperator`（equals / not-equals / contains / not-contains / starts-with / ends-with / gt / gte / lt / lte / between / in / not-in / empty / not-empty）。

#### Scenario: 数字范围过滤

- **WHEN** filter 为 `{ columnId: 'price', operator: 'gte', value: 100 }`
- **THEN** `CellFilterMatcher` 判断 `price >= 100` 的行通过

#### Scenario: 文本包含过滤

- **WHEN** filter 为 `{ columnId: 'symbol', operator: 'contains', value: 'BTC' }`
- **THEN** `CellFilterMatcher` 判断 symbol 包含 'BTC' 的行通过
