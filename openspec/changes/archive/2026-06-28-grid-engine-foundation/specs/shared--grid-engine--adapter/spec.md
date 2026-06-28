# TanStack Adapter

> 对应源码: `src/shared/grid-engine/src/adapter/TanStackAdapter.ts`
> 架构文档: `openspec/specs/global/grid-engine-architecture.md` §9

## ADDED Requirements

### Requirement: ColumnSchema 数组转换为 TanStack ColumnDef

系统 SHALL 提供 `createTanStackColumns<TData>(columns: ColumnSchema[], columnHelper: ColumnHelper<TData>): ColumnDef<TData, unknown>[]` 纯函数。

此函数 MUST 对每个 `ColumnSchema` 执行：
1. 通过 `getColumnType(col.type)` 查找 Registry
2. 将找到的 `ColumnTypeDefinition` 映射到 TanStack 的 `sortingFn` / `filterFn` / `cell` 回调
3. 若列类型未注册，`cell` 回退到 `String(value)`
4. 将 `ColumnSchema` 的元数据（width/minWidth/maxWidth/sortable/filterable/align）映射到 TanStack 的 `meta`

#### Scenario: 转换包含 price 列的定义

- **WHEN** 输入 `[{ id: 'price', title: 'Price', type: 'price', width: 100 }]`
- **THEN** 返回的 ColumnDef 中 `cell` 调用 `price` 类型的 Renderer，`sortingFn` 使用 `(a, b) => a - b`

#### Scenario: 转换未注册类型列

- **WHEN** 输入 `[{ id: 'custom', title: 'Custom', type: 'unknown_xyz' }]`
- **THEN** 返回的 ColumnDef 中 `cell` 调用 `String(value)`，`sortingFn` 为 `'alphanumeric'`，不抛错

#### Scenario: 空列数组

- **WHEN** 输入 `[]`
- **THEN** 返回 `[]`

### Requirement: Adapter 为内部实现细节

`createTanStackColumns` SHALL 被标记为 `@internal`（TSDoc），不鼓励业务代码直接调用。业务代码应通过 `useGridEngine` 或 `GridEngine` 实例间接使用 Adapter。

#### Scenario: 业务代码不 import Adapter

- **WHEN** 业务代码 `import { useGridEngine } from '@hon/edgeloop/grid-engine'`
- **THEN** 无需 import `createTanStackColumns`，转换自动化
