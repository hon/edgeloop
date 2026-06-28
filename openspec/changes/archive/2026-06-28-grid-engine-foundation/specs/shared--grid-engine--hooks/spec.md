# Grid Engine React Hooks

> 对应源码: `src/shared/grid-engine/src/hooks/`
> 架构文档: `openspec/specs/global/grid-engine-architecture.md` §12

## ADDED Requirements

### Requirement: useGridEngine Hook

系统 SHALL 提供 `useGridEngine<TData>(schema: GridSchema<TData>, options: GridEngineOptions<TData>): UseGridEngineResult<TData>` React Hook。

此 Hook MUST：
1. 在组件挂载时调用 `createGridEngine(schema, options)`
2. 调用 `dataFetcher` 并管理 `GridStatus` 四种状态的转换
3. 在 `schema` 或 `options` 引用变化时重新创建引擎（通过 React 的依赖追踪）
4. 在组件卸载时清理订阅

返回 `UseGridEngineResult<TData>`:
- `engine: GridEngine<TData>` — 引擎实例
- `rows: TData[]` — 当前视图过滤/排序后的行
- `status: GridStatus` — discriminated union（非 `isLoading` / `error` 分离字段）
- `reload: () => Promise<void>` — 重新加载

#### Scenario: 挂载后自动加载数据

- **WHEN** 组件挂载，`dataFetcher` 返回 `[{ id: 1, symbol: 'BTC' }]`
- **THEN** `status` 为 `{ type: 'ready', rows: [{ id: 1, symbol: 'BTC' }] }`

#### Scenario: 数据加载失败

- **WHEN** `dataFetcher` 抛出 `new Error('Network error')`
- **THEN** `status` 为 `{ type: 'error', error: Error('Network error'), retry: <函数> }`

#### Scenario: 数据为空

- **WHEN** `dataFetcher` 返回 `[]`
- **THEN** `status` 为 `{ type: 'empty', message: '暂无数据' }`

#### Scenario: 卸载时取消订阅

- **WHEN** 组件卸载
- **THEN** 引擎内部的 subscriber 列表移除该组件的 listener，不再触发 setState

### Requirement: useGridView Hook

系统 SHALL 提供 `useGridView<TData>(engine: GridEngine<TData>): UseGridViewResult` React Hook。

返回：
- `currentView: ViewSchema`
- `setView: (viewId: string) => void`
- `setSort: (rules: SortRule[]) => void`
- `setFilter: (rules: FilterRule[]) => void`
- `toggleColumn: (columnId: string) => void`

#### Scenario: 切换视图后 currentView 更新

- **WHEN** schema 有 `default` 和 `kanban` 两个视图，调用 `setView('kanban')`
- **THEN** `currentView.id` 为 `'kanban'`

#### Scenario: toggleColumn 切换列可见性

- **WHEN** `currentView.hiddenColumns` 为 `[]`，调用 `toggleColumn('price')`
- **THEN** `currentView.hiddenColumns` 包含 `'price'`

#### Scenario: toggleColumn 再次切换恢复列

- **WHEN** `currentView.hiddenColumns` 包含 `'price'`，调用 `toggleColumn('price')`
- **THEN** `currentView.hiddenColumns` 不包含 `'price'`
