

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
