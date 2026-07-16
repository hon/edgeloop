# shared--grid-engine--column-description

## Purpose
定义 GridEngine 列 schema 的 `description` 可选字段及其表头 tooltip 渲染契约，并规范 TradingHistoryPage / TradingLedgerPage 通过 `useGridEngine` 完整通路消费该能力。目标是让每列表头 hover 即显示中文列说明，提升交易类表格的可读性。

## Requirements

### Requirement: ColumnSchema 支持 description 字段

`ColumnSchema` SHALL 支持可选的 `description` 字段，用于存储列的说明/帮助文本。

#### Scenario: description 为列定义的可选字段

- **WHEN** 业务代码定义 `ColumnSchema` 时
- **THEN** 可以传入 `description?: string` 字段
- **AND** 不传时不影响现有行为

#### Scenario: description 不影响列的排序/过滤/编辑

- **WHEN** `ColumnSchema` 设置了 `description`
- **THEN** 列的排序、过滤、编辑行为与未设置时完全一致

### Requirement: description 渲染为表头 tooltip

当 `ColumnSchema` 包含 `description` 时，表头 SHALL 在列标题旁显示提示信息。

#### Scenario: description 存在时表头显示 tooltip

- **WHEN** 列定义包含 `description: "已实现盈亏，含手续费"`
- **THEN** 表头标题旁显示提示图标或文本
- **AND** 用户 hover 时显示说明文本

#### Scenario: description 为空时表头行为不变

- **WHEN** 列定义不包含 `description`
- **THEN** 表头仅显示标题，行为与未改动前完全一致

### Requirement: TradingHistoryPage 使用 useGridEngine 完整通路

`TradingHistoryPage` SHALL 通过 `useGridEngine` 管理数据加载和状态，不再使用 `TableView` 独立模式。

#### Scenario: 页面初始化显示 loading 状态

- **WHEN** `TradingHistoryPage` 加载
- **THEN** `useGridEngine` 返回 `status.type === 'loading'`
- **AND** 页面上显示加载指示器

#### Scenario: 数据加载完成后显示表格

- **WHEN** `dataFetcher` 返回数据
- **THEN** `useGridEngine` 状态变为 `ready`
- **AND** 表格渲染全部行数据

#### Scenario: 搜索过滤在 engine rows 之上叠加

- **WHEN** 用户在搜索框输入品种代码
- **THEN** 过滤逻辑在 `useGridEngine` 返回的 `rows` 之上执行
- **AND** engine 内部数据不受影响

#### Scenario: 方向筛选与搜索可组合使用

- **WHEN** 用户选择"买入"筛选且搜索框中输入"茅台"
- **THEN** 同时应用方向筛选和搜索过滤，仅显示匹配的记录

### Requirement: TradingHistoryPage 列定义补充 description

`TradingHistoryPage` 的列定义 SHALL 包含 `description` 字段，为每列提供中文说明。

#### Scenario: 所有列都有 description

- **WHEN** 用户查看历史交易记录表格
- **THEN** 每列表头 hover 时显示对应的列说明

### Requirement: TradingLedgerPage 列定义补充 description

`TradingLedgerPage` 的列定义 SHALL 同步补充 `description` 字段。

#### Scenario: 台账页列均有 description

- **WHEN** 用户查看交易台账表格
- **THEN** 每列表头 hover 时显示对应的列说明
