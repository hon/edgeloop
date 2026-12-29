

## Purpose

历史交易记录的数据源与成交数量来源规范。

## Requirements

### Requirement: 历史交易记录数据源
历史交易记录页 SHALL 从本地 PG 归档（`GET /api/archive/orders`）读取历史订单，而非实时调用 `EngineClient` 的 OKX API。

#### Scenario: 正常加载
- **WHEN** 用户打开历史交易记录页
- **THEN** 页面请求 `/api/archive/orders` 并渲染返回的历史订单

#### Scenario: 冷启动降级
- **WHEN** 归档接口返回空数据且同步尚未完成
- **THEN** 页面回退到 `EngineClient` 实时 API 获取订单历史，并展示「同步中」状态提示

### Requirement: 成交数量来源
历史订单的成交数量 SHALL 直接采用 `trade_orders.fill_sz` 字段，不再通过实时 `fills` 聚合计算。

#### Scenario: 数量采用归档值
- **WHEN** 渲染一条历史订单且 `fillSz` 存在
- **THEN** 页面使用 `fillSz` 作为成交数量，不再调用 `/api/trade/fills` 做聚合

#### Scenario: 移除实时聚合
- **WHEN** 构建历史订单列表
- **THEN** 不再发起 `fillSums` 实时聚合请求（该逻辑被移除）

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
