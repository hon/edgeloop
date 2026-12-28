

## Purpose

订单状态机创建、合法/非法转换与快照。

## Requirements

### Requirement: OrderStateMachine 创建

系统 SHALL 支持从 `OrderStatus` 初始状态创建状态机实例。

#### Scenario: 从 Pending 初始状态创建

- **WHEN** 创建一个新的 `OrderStateMachine` 实例
- **THEN** `current()` 返回 `OrderStatus::Pending`

### Requirement: 合法状态转换

系统 SHALL 支持以下合法状态转换路径：

| 路径 | 触发事件 | 目标状态 |
|------|---------|---------|
| Pending → Submitted | `OrderEvent::Submit { exchange_order_id }` | `Submitted { exchange_order_id }` |
| Pending → Rejected | `OrderEvent::Reject { reason, code }` | `Rejected { reason, exchange_code }` |
| Submitted → Filled | `OrderEvent::Fill { filled_qty, avg_price }` | `Filled { filled_qty, avg_price }` |
| Submitted → PartialFill | `OrderEvent::PartialFill { filled_qty, remaining_qty }` | `PartialFill { filled_qty, remaining_qty }` |
| Submitted → Cancelled | `OrderEvent::Cancel` | `Cancelled` |
| Submitted → Expired | `OrderEvent::Expire` | `Expired` |
| PartialFill → Filled | `OrderEvent::Fill { filled_qty, avg_price }` | `Filled { filled_qty, avg_price }` |
| PartialFill → Cancelled | `OrderEvent::Cancel` | `Cancelled` |

> **注意**：`Submitted → PartialFill` 和 `PartialFill → Filled` 路径中，`filled_qty` 需为累加值（累计成交总量），`avg_price` 为加权平均价。

#### Scenario: Pending → Submitted 正常提交

- **WHEN** 对 `Pending` 状态的状态机调用 `transition(OrderEvent::Submit { exchange_order_id: "EX123" })`
- **THEN** `current()` 返回 `OrderStatus::Submitted { exchange_order_id: "EX123" }`

#### Scenario: Pending → Rejected 风控拒绝

- **WHEN** 对 `Pending` 状态的状态机调用 `transition(OrderEvent::Reject { reason: "risk check failed", code: Some("30001") })`
- **THEN** `current()` 返回 `OrderStatus::Rejected { reason: "risk check failed", exchange_code: Some("30001") }`

#### Scenario: Submitted → PartialFill → Filled 部分成交后全成

- **WHEN** 先调用 `transition(PartialFill { filled_qty: dec!(0.5), remaining_qty: dec!(0.5) })` 再调用 `transition(Fill { filled_qty: dec!(1.0), avg_price: dec!(50000) })`
- **THEN** 状态机到达 `Filled { filled_qty: dec!(1.0), avg_price: dec!(50000) }`

#### Scenario: Submitted → Cancelled 主动撤单

- **WHEN** 对 `Submitted` 状态调用 `transition(OrderEvent::Cancel)`
- **THEN** `current()` 返回 `Cancelled`

#### Scenario: Submitted → Expired 过期

- **WHEN** 对 `Submitted` 状态调用 `transition(OrderEvent::Expire)`
- **THEN** `current()` 返回 `Expired`

#### Scenario: PartialFill → Cancelled 部分成交后撤单

- **WHEN** 对 `PartialFill` 状态调用 `transition(OrderEvent::Cancel)`
- **THEN** `current()` 返回 `Cancelled`

### Requirement: 非法转换拒绝

系统 SHALL 拒绝非法状态转换并返回 `Error::StateMachine("invalid transition from <current> via <event>")`。

#### Scenario: Filled → Submit 拒绝

- **WHEN** 对 `Filled` 状态调用 `transition(OrderEvent::Submit { .. })`
- **THEN** 返回 `Err` 且错误消息包含 "invalid transition"

#### Scenario: Cancelled → Fill 拒绝

- **WHEN** 对 `Cancelled` 状态调用 `transition(OrderEvent::Fill { .. })`
- **THEN** 返回 `Err` 且错误消息包含 "invalid transition"

#### Scenario: Rejected → Cancel 拒绝

- **WHEN** 对 `Rejected` 状态调用 `transition(OrderEvent::Cancel)`
- **THEN** 返回 `Err` 且错误消息包含 "invalid transition"

#### Scenario: Expired → Submit 拒绝

- **WHEN** 对 `Expired` 状态调用 `transition(OrderEvent::Submit { .. })`
- **THEN** 返回 `Err` 且错误消息包含 "invalid transition"

### Requirement: 状态机快照

系统 SHALL 提供 `current()` 方法用于获取当前状态快照，以及 `is_terminal()` 方法用于判断是否处于终态（Filled / Rejected / Cancelled / Expired）。

#### Scenario: current() 返回当前状态

- **WHEN** 创建状态机并调用 `transition(OrderEvent::Cancel)` 后调用 `current()`
- **THEN** `current().kind()` 返回 `OrderStatusKind::Cancelled`

#### Scenario: is_terminal() 判断终态

- **WHEN** 状态机处于 `Filled` / `Rejected` / `Cancelled` / `Expired` 状态
- **THEN** `is_terminal()` 返回 `true`

#### Scenario: 非终态判断

- **WHEN** 状态机处于 `Pending` / `Submitted` / `PartialFill` 状态
- **THEN** `is_terminal()` 返回 `false`
