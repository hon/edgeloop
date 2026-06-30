# 历史交易记录规范

## ADDED Requirements

### Requirement: 历史交易记录表格

系统 SHALL 在 `/trading-journal/list` 路由下展示所有历史交易记录的表格页面。

#### Scenario: 历史记录表格展示
- **WHEN** 用户访问 `/trading-journal/list`
- **THEN** 页面显示历史交易记录表格，列定义与台账 Grid 一致（时间、品种、方向、价格、数量、成交额、手续费、盈亏、状态）

#### Scenario: 表格分页
- **WHEN** 历史记录超过一页
- **THEN** 表格底部分页控件显示，每页 15 条，支持切换页码

### Requirement: 历史记录搜索

系统 SHALL 支持通过品代码或名称搜索历史交易记录。

#### Scenario: 搜索过滤
- **WHEN** 用户在搜索框输入品种代码或名称关键字
- **THEN** 表格实时过滤，仅显示匹配的记录

### Requirement: 历史记录方向筛选

系统 SHALL 支持按方向（全部/买入/卖出）筛选历史记录。

#### Scenario: 方向筛选
- **WHEN** 用户点击"全部"/"买入"/"卖出"筛选按钮
- **THEN** 表格过滤为对应方向的交易记录

### Requirement: 历史记录页面导航

系统 SHALL 在历史记录页面提供返回统计看板的导航。

#### Scenario: 页面导航
- **WHEN** 用户访问 `/trading-journal/list`
- **THEN** 页面头部显示标题「历史交易记录」和返回统计看板的入口
