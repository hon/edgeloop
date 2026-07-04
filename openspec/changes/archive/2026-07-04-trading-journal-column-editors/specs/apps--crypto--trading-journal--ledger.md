# 交易台账规范 — Delta

## MODIFIED Requirements

### Requirement: 交易台账 Grid 展示

系统 SHALL 在 `/trading-journal/ledger` 路由下展示当月交易明细 Grid，使用 grid-engine 的 `TableView` 组件。

#### Scenario: Grid 列定义
- **WHEN** 用户访问 `/trading-journal/ledger`
- **THEN** Grid 显示以下列：
  - 时间（datetime 类型，显示开仓↔平仓时间区间格式）
  - 品种（symbol 类型，品种代码 + 名称）
  - 方向（direction 类型，多=紫色/空=橙色 badge）
  - 价格（price 类型，¥ 前缀等宽字体）
  - 数量（number 类型，等宽字体右对齐）
  - 成交额（price 类型，¥ 前缀）
  - 手续费（price 类型，¥ 前缀）
  - 盈亏（price 类型，正值绿色/负值红色/零值灰色）
  - 状态（tag 类型，持仓中蓝色/已平仓灰色/部分成交琥珀色 dot）

**变更说明：**
- 时间列描述从「显示时分秒」改为「显示开仓↔平仓时间区间」
- 方向列颜色从「买入绿色/卖出红色」改为「多=紫色/空=橙色」

### Requirement: 在台账中新增交易记录

系统 SHALL 支持在台账 Grid 末尾行直接录入新增交易记录。

#### Scenario: 新行可编辑
- **WHEN** 新行被插入
- **THEN** 用户可在各列直接输入值，editable 列通过 CellEditorScheduler 渲染对应编辑器

**变更说明：**
- 方向列编辑器改用 shadcn/ui ToggleGroup（多/空），不再使用文本输入框
- 时间列编辑器改用 Popover + Calendar(range mode) + time inputs，支持选择开仓→平仓时间区间

## ADDED Requirements

### Requirement: 平仓时间数据存储

系统 SHALL 支持存储交易的平仓时间，以支持时间区间展示。

#### Scenario: 新增记录默认不含平仓时间
- **WHEN** 用户通过「增加记录」按钮添加新交易记录
- **THEN** 该记录的 exitDate 和 exitTime 字段为空

#### Scenario: 平仓时间编辑
- **WHEN** 用户在交易时间列编辑器中选择日期范围和时间范围
- **THEN** 开仓日期+时间写入 date/time 字段，平仓日期+时间写入 exitDate/exitTime 字段

### Requirement: 时间列渲染时间区间

系统 SHALL 在交易时间列中以区间格式展示开仓和平仓时间。

#### Scenario: 已平仓交易显示时间区间
- **WHEN** 交易记录有 exitDate/exitTime 值
- **THEN** 显示格式为 `YYYY/M/D HH:mm ↔ HH:mm`（同日）或 `YYYY/M/D HH:mm ↔ M/D HH:mm`（跨日）

#### Scenario: 未平仓交易仅显示开仓时间
- **WHEN** 交易记录无 exitDate/exitTime
- **THEN** 显示格式为 `YYYY/M/D HH:mm ↔ —`

## REMOVED Requirements

### Requirement: 时间列单向时间显示

**Reason**: 被时间区间显示取代

**Migration**: 时间列渲染器从单时间显示更新为区间显示格式
