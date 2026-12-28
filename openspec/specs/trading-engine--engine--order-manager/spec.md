

## Purpose

OrderManager 的订单创建、提交、状态更新与活跃订单枚举。

## Requirements

### Requirement: OrderManager 创建与配置

系统 SHALL 支持创建 OrderManager 实例，可选传入 `Box<dyn BrokerGateway>` 用于与 Broker 交互。

#### Scenario: 不传入 Broker

- **WHEN** 使用 `OrderManager::new()` 创建
- **THEN** OrderManager 内部的 broker 为 `None`

#### Scenario: 传入 Broker

- **WHEN** 使用 `OrderManager::with_broker(broker)` 创建
- **THEN** OrderManager 内部持有该 broker 引用

### Requirement: submit_order 创建新订单

系统 SHALL 支持通过 `submit_order(params: CreateOrderParams)` 创建一个新订单，并为其生成唯一的 `client_order_id`。

`submit_order` 方法 SHALL：
1. 使用 `Uuid::new_v4()` 生成 `client_order_id`
2. 创建一个初始状态为 `Pending` 的状态机
3. 将状态机存入内部存储（以 `client_order_id` 为 key）
4. 返回 `client_order_id`

#### Scenario: submit_order 成功

- **WHEN** 调用 `submit_order(CreateOrderParams { symbol: "BTC-USDT", .. })`
- **THEN** 返回一个非空字符串（UUID 格式的 client_order_id）

#### Scenario: submit_order 不重复 client_order_id

- **WHEN** 连续调用 `submit_order` 两次各不同的 params
- **THEN** 返回的两个 `client_order_id` 不相同

### Requirement: 状态更新方法

系统 SHALL 提供以下状态更新方法，内部查找对应订单的状态机并调用 `transition()`：

#### Scenario: 按 client_order_id 查询订单状态

- **WHEN** 调用 `get_order(client_order_id)`
- **THEN** 返回 `Option<&OrderStatus>`（存在时）或 `None`（不存在时）

#### Scenario: update_fill 更新成交

- **WHEN** 订单状态为 `Submitted`，调用 `update_fill(client_order_id, filled_qty, avg_price)`
- **THEN** 订单状态变为 `Filled`

#### Scenario: update_partial_fill 部分成交

- **WHEN** 订单状态为 `Submitted`，调用 `update_partial_fill(client_order_id, filled_qty, remaining_qty)`
- **THEN** 订单状态变为 `PartialFill`

#### Scenario: cancel_order 撤单

- **WHEN** 订单状态为 `Submitted`，调用 `cancel_order(client_order_id)`
- **THEN** 订单状态变为 `Cancelled`

#### Scenario: reject_order 拒绝

- **WHEN** 订单状态为 `Pending`，调用 `reject_order(client_order_id, reason)`
- **THEN** 订单状态变为 `Rejected`

#### Scenario: expire_order 过期

- **WHEN** 订单状态为 `Submitted`，调用 `expire_order(client_order_id)`
- **THEN** 订单状态变为 `Expired`

#### Scenario: 更新不存在的订单

- **WHEN** 对不存在的 `client_order_id` 调用任意更新方法
- **THEN** 返回 `Error::StateMachine("order not found: <id>")`

### Requirement: 活跃订单枚举

系统 SHALL 提供 `active_orders()` 方法，返回所有处于非终态（Pending / Submitted / PartialFill）的订单状态迭代器。

#### Scenario: active_orders 返回活跃订单

- **WHEN** 有 3 个订单（2 个活跃、1 个已成交），调用 `active_orders()`
- **THEN** 返回 2 个条目，均为非终态

#### Scenario: 全部订单已结束

- **WHEN** 所有订单均为终态，调用 `active_orders()`
- **THEN** 返回空迭代器
