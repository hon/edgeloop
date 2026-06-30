# Column Grouping — 列分组支持

> Grid Engine 列分组语义能力。属于 `shared/grid-engine` 模块。

## ADDED Requirements

### Requirement: ColumnSchema 支持 groupId 字段

`ColumnSchema` SHALL 支持可选的 `groupId` 和 `groupTitle` 字段，用于声明该列所属的逻辑分组。

- `groupId` — 组标识符，同一逻辑组的列使用相同的 `groupId` 值。可选，不设则该列不属于任何组。
- `groupTitle` — 组标题，用于在表头渲染嵌套标题文本。可选，建议仅在组内首个列上设置。

#### Scenario: 带分组的列定义

- **WHEN** 业务代码声明带有 `groupId` 的 `ColumnSchema`
- **THEN** 该列 SHALL 在表头渲染时归属于对应的组标题下
- **AND** 不带 `groupId` 的列 SHALL 保持现有单层表头渲染

#### Scenario: 无分组时行为不变

- **WHEN** 所有列的 `groupId` 均为 `undefined`
- **THEN** Grid Engine 的所有行为 SHALL 与添加此字段前完全相同

#### Scenario: groupTitle 只在首个列上设置

- **WHEN** 同一 `groupId` 的多个列中，仅在第一个列上设置了 `groupTitle`
- **THEN** 该 `groupId` 的组标题 SHALL 使用这个 `groupTitle` 值

### Requirement: TanStackAdapter 输出嵌套 ColumnDef

`createTanStackColumns` SHALL 在检测到 `groupId` 时，将属于同一组的列包裹在 TanStack 嵌套 `ColumnDef` 中。

- 同一 `groupId` 的列 SHALL 作为 `columns: ColumnDef[]` 子数组，放在一个只读的 group header ColumnDef 下
- 不同 `groupId` 的列和不带 `groupId` 的列 SHALL 保持同层平铺
- 嵌套结构 SHALL 保持原列顺序

#### Scenario: 单组列产生嵌套表头

- **WHEN** 有两列 `{ id: 'entry', groupId: 'entry-info', groupTitle: '开仓信息' }` 和 `{ id: 'entryDate', groupId: 'entry-info' }`
- **THEN** TanStackAdapter 输出 `[{ header: '开仓信息', columns: [entry, entryDate] }]`
- **AND** 该组表头列 SHALL 不可排序、不可过滤

#### Scenario: 多组混合列保持平铺与嵌套并存

- **WHEN** 列定义为 `[a(无分组), b(groupX), c(groupX), d(无分组), e(groupY)]`
- **THEN** 输出为 `[a, { header: '组X', columns: [b, c] }, d, { header: '组Y', columns: [e] }]`

### Requirement: TableView 无代码改动

`TableView` SHALL 无需修改即能渲染嵌套表头。TanStack `useReactTable` 原生支持嵌套 `ColumnDef[]` 结构，会自动渲染多级 `<thead>` 行。

#### Scenario: 嵌套表头自动渲染

- **WHEN** TanStackAdapter 输出了嵌套 `ColumnDef[]`
- **THEN** `TableView` 渲染的 `<table>` SHALL 显示多级表头行，组标题位于上级行
- **AND** 原 `flexRender(header.column.columnDef.header, ...)` 渲染逻辑 SHALL 无需修改
