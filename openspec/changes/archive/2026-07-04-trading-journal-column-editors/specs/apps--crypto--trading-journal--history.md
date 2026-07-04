# 历史交易记录规范 — Delta

## MODIFIED Requirements

### Requirement: 历史交易记录表格

系统 SHALL 在 `/trading-journal/list` 路由下展示所有历史交易记录的表格页面。

#### Scenario: 历史记录表格展示
- **WHEN** 用户访问 `/trading-journal/list`
- **THEN** 页面显示历史交易记录表格，列定义与台账 Grid 一致（时间、品种、方向、价格、数量、成交额、手续费、盈亏、状态）

**变更说明：**
- 时间列渲染格式同步更新为开仓↔平仓时间区间
- 方向列 badge 从「买入绿色/卖出红色」改为「多=紫色/空=橙色」

### Requirement: 历史记录方向筛选

系统 SHALL 支持按方向（全部/多/空）筛选历史记录。

#### Scenario: 方向筛选
- **WHEN** 用户点击"全部"/"多"/"空"筛选按钮
- **THEN** 表格过滤为对应方向的交易记录

**变更说明：**
- 筛选选项从「全部/买入/卖出」改为「全部/多/空」
- 底层 TradeSide 类型从 `'buy' | 'sell'` 改为 `'long' | 'short'`
