

## Purpose

交易台账的数据源与成交明细字段规范。

## Requirements

### Requirement: 交易台账数据源
交易台账页 SHALL 从本地 PG 归档（`GET /api/archive/fills`）读取当月成交明细，而非实时调用 `EngineClient` 的 OKX API。

#### Scenario: 正常加载
- **WHEN** 用户打开交易台账页
- **THEN** 页面请求 `/api/archive/fills` 并渲染返回的最近成交记录

#### Scenario: 冷启动降级
- **WHEN** 归档接口返回空数据且同步尚未完成
- **THEN** 页面回退到 `EngineClient` 实时 API 获取成交，并在界面展示「同步中」状态提示

### Requirement: 成交明细字段
页面 SHALL 展示成交时间、品种、方向、成交价、数量、成交额、手续费、盈亏。

#### Scenario: 字段渲染
- **WHEN** 渲染一条成交记录
- **THEN** 显示 time/date/symbol/name/side/price/qty/amount/fee/pnl/status 字段

### Requirement: 交易台账 Grid 展示

系统 SHALL 在 `/trading-journal/ledger` 路由下展示当月交易明细 Grid，使用 grid-engine 的 `TableView` 组件。

#### Scenario: Grid 列定义

- **WHEN** 用户访问 `/trading-journal/ledger`
- **THEN** Grid 显示以下列：
  - 时间（datetime 类型，显示时分秒）
  - 品种（symbol 类型，品种代码 + 名称）
  - 方向（direction 类型，买入绿色/卖出红色 badge）
  - 价格（price 类型，¥ 前缀等宽字体）
  - 数量（number 类型，等宽字体右对齐）
  - 成交额（price 类型，¥ 前缀）
  - 手续费（price 类型，¥ 前缀）
  - 盈亏（price 类型，正值绿色/负值红色/零值灰色）
  - 状态（tag 类型，持仓中蓝色/已平仓灰色/部分成交琥珀色 dot）

#### Scenario: Grid 列可排序

- **WHEN** 用户点击列头
- **THEN** 该列按升序/降序切换排序

#### Scenario: 空状态展示

- **WHEN** 当月无交易记录
- **THEN** Grid 显示"暂无数据"空状态提示

### Requirement: 按月份切换台账

系统 SHALL 支持按月份切换查看不同月份的台账。

#### Scenario: 月份选择器

- **WHEN** 用户访问 `/trading-journal/ledger`
- **THEN** 页面工具栏显示上/下月份切换按钮和当前月份显示（YYYY年M月格式）

#### Scenario: 月份切换

- **WHEN** 用户点击上/下月切换按钮
- **THEN** Grid 更新显示对应月份的交易记录

### Requirement: 在台账中新增交易记录

系统 SHALL 支持在台账 Grid 末尾行直接录入新增交易记录。

#### Scenario: 「增加记录」按钮

- **WHEN** 用户点击表格底部的「增加记录」按钮
- **THEN** Grid 末尾插入一行空行（所有字段默认为空），光标聚焦到"时间"列

#### Scenario: 新行可编辑

- **WHEN** 新行被插入
- **THEN** 用户可在各列直接输入值，editable 列通过 CellEditorScheduler 渲染对应编辑器

### Requirement: 台账页面布局

台账页面 SHALL 遵循 DESIGN.md 布局规范。

#### Scenario: 页面结构

- **WHEN** 用户访问 `/trading-journal/ledger`
- **THEN** 页面顶部显示页面标题「交易台账」+ 月份切换工具栏，下方为 Grid 表格，底部为「增加记录」按钮
