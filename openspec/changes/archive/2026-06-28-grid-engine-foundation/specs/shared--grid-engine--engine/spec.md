# Grid Engine 实例

> 对应源码: `src/shared/grid-engine/src/engine/GridEngine.ts`
> 架构文档: `openspec/specs/global/grid-engine-architecture.md` §8

## ADDED Requirements

### Requirement: 创建 Grid Engine 实例

系统 SHALL 提供 `createGridEngine<TData>(schema: GridSchema<TData>, options: GridEngineOptions<TData>): GridEngine<TData>` 工厂函数。

`GridEngineOptions` MUST 包含：
- `dataFetcher: () => Promise<TData[]>` — 数据获取函数
- `primaryKey?: string` — 主键字段名，默认 `'id'`

`GridEngineOptions` MAY 包含：
- `dataMutator?` — 写操作回调（`addRow` / `updateRow` / `deleteRow`）
- `optimistic?: boolean` — 是否启用乐观更新，默认 `false`

#### Scenario: 创建基本引擎

- **WHEN** 调用 `createGridEngine(schema, { dataFetcher: () => Promise.resolve([...]) })`
- **THEN** 返回符合 `GridEngine<TData>` 接口的实例，初始状态为 `{ type: 'loading' }`

#### Scenario: 创建引擎时 schema.views 为空

- **WHEN** `schema.views` 为 `[]`
- **THEN** 抛出 `Error('GridSchema.views must contain at least one view')`

### Requirement: 数据 CRUD 操作

`GridEngine` MUST 支持：
- `getRows(): TData[]` — 获取当前视图过滤后的所有行
- `addRow(row: Partial<TData>): Promise<TData>` — 添加一行。若配置了 `dataMutator.addRow`，调用之并刷新数据；否则仅本地添加
- `updateRow(id: string, changes: Partial<TData>): Promise<TData>` — 更新一行
- `deleteRow(id: string): Promise<void>` — 删除一行

#### Scenario: 添加行无 dataMutator

- **WHEN** 引擎无 `dataMutator`，调用 `addRow({ symbol: 'BTC/USD' })`
- **THEN** 新行追加到本地 rows，`getRows()` 包含该行

#### Scenario: 添加行带 dataMutator

- **WHEN** 引擎有 `dataMutator.addRow`，调用 `addRow({ symbol: 'BTC/USD' })`
- **THEN** 先调 `dataMutator.addRow`，成功后将返回的行追加到本地 rows

#### Scenario: 更新不存在的行

- **WHEN** 调用 `updateRow('non-existent-id', { price: 100 })`
- **THEN** 抛出 `Error('Row with id "non-existent-id" not found')`

### Requirement: 视图管理

`GridEngine` MUST 支持：
- `setView(viewId: string): void` — 切换到指定视图。若 viewId 不存在，抛错
- `getCurrentView(): ViewSchema` — 返回当前视图定义
- `updateCurrentView(partial: Partial<ViewSchema>): void` — 更新当前视图的排序/过滤/隐藏列

#### Scenario: 切换到不存在的视图

- **WHEN** 调用 `setView('non-existent-view')`
- **THEN** 抛出 `Error('View "non-existent-view" not found in schema')`

#### Scenario: 切换视图后 getRows 反映新视图的排序

- **WHEN** 当前视图 `default`（无排序），切换到 `sorted-view`（按 date 降序）
- **THEN** `getRows()` 返回按 date 降序排列的行

### Requirement: 列操作

`GridEngine` MUST 支持：
- `addColumn(column: ColumnSchema): void` — 动态添加列
- `moveColumn(columnId: string, toIndex: number): void` — 移动列位置
- `hideColumn(columnId: string): void` — 在当前视图中隐藏列
- `showColumn(columnId: string): void` — 显示已隐藏的列

#### Scenario: 添加重复列

- **WHEN** 调用 `addColumn({ id: 'existing-column', ... })` 且该 columnId 已存在
- **THEN** 抛出 `Error('Column "existing-column" already exists')`

### Requirement: 查询操作

`GridEngine` MUST 支持：
- `sort(rules: SortRule[]): void` — 应用排序
- `filter(rules: FilterRule[]): void` — 应用过滤
- `group(rules: GroupRule[]): void` — 应用分组（Phase 1 可仅存储规则，Phase 3 View 层消费）

#### Scenario: 排序后 getRows 反映新顺序

- **WHEN** 数据为 `[{ id: 1, price: 100 }, { id: 2, price: 50 }]`，调用 `sort([{ columnId: 'price', direction: 'asc' }])`
- **THEN** `getRows()` 返回 `[{ id: 2, price: 50 }, { id: 1, price: 100 }]`

#### Scenario: 过滤后 getRows 仅含匹配行

- **WHEN** 数据为 `[{ id: 1, symbol: 'BTC' }, { id: 2, symbol: 'ETH' }]`，调用 `filter([{ columnId: 'symbol', operator: 'equals', value: 'BTC' }])`
- **THEN** `getRows()` 返回 `[{ id: 1, symbol: 'BTC' }]`

### Requirement: 状态管理

`GridEngine` MUST 暴露 `status: GridStatus`（非 `isLoading` / `loadError` 分离字段）。

`GridEngine` MUST 暴露 `reload(): Promise<void>` — 重新调用 `dataFetcher` 刷新数据。

`GridEngine` MUST 暴露 `subscribe(listener: (rows: TData[]) => void): () => void` — 订阅数据变更，返回取消订阅函数。

#### Scenario: reload 后状态恢复

- **WHEN** 引擎处于 `ready` 状态，调用 `reload()`
- **THEN** `status` 立即变为 `{ type: 'loading' }`，`dataFetcher` 完成后变回 ready/error

#### Scenario: 取消订阅后不再收到通知

- **WHEN** 调用 `subscribe()` 获取 `unsubscribe`，然后调用 `unsubscribe()`
- **THEN** 后续数据变更不触发该 listener
