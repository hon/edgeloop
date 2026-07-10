## MODIFIED Requirements

### Requirement: OrderManager 结构扩展

系统 SHALL 扩展 `OrderManager` 结构体，新增 `pg: Option<PgPool>` 字段用于可选持久化。

#### Scenario: new() 不持 PG 连接

- **WHEN** 使用 `OrderManager::new()` 创建
- **THEN** `self.pg` 为 `None`

#### Scenario: with_pg() 持 PG 连接

- **WHEN** 使用 `OrderManager::with_pg(pool, risk_chain)` 创建
- **THEN** `self.pg` 为 `Some(pool)`，`self.risk_chain` 为 `Some(risk_chain)`

### Requirement: execute_order 持久化增强

`execute_order()` 行为 SHALL 扩展为：风控预检 → 幂等检查 → 创建状态机 → 持久化 → 暂存。

#### Scenario: 有持久化时写入 PG

- **WHEN** `self.pg` 为 `Some(pool)` 且调用 `execute_order()`
- **THEN** 订单写入 `orders` 表和 `idempotency_keys` 表

#### Scenario: 无持久化时行为不变

- **WHEN** `self.pg` 为 `None` 且调用 `execute_order()`
- **THEN** 行为同 P2.3d — 仅风控 + 内存暂存

#### Scenario: 幂等键重复时返回已有订单

- **WHEN** 调用 `execute_order()` 且 `client_order_id` 已存在于 `idempotency_keys`
- **THEN** 跳过风控，从 `orders` 表加载已有订单状态返回

## ADDED Requirements

### Requirement: recover() 崩溃恢复

系统 SHALL 提供 `OrderManager::recover()` 方法，从 PG 加载非终态订单到内存。

#### Scenario: 有可恢复订单

- **WHEN** PG 中存在非终态订单，调用 `recover()`
- **THEN** OrderManager 的 `orders` HashMap 包含这些订单的状态机

#### Scenario: 无可恢复订单

- **WHEN** PG 中无非终态订单，调用 `recover()`
- **THEN** OrderManager 的 `orders` HashMap 为空

### Requirement: persist_order() 持久化方法

系统 SHALL 提供 `persist_order()` 内部方法，将单个订单状态机写入或更新到 `orders` 表。

#### Scenario: 新订单写入

- **WHEN** 订单首次调用 `persist_order()`
- **THEN** `orders` 表新增一行，`idempotency_keys` 表新增对应行

#### Scenario: 已有订单更新

- **WHEN** 订单第二次调用 `persist_order()`
- **THEN** `orders` 表对应行的 `status_json`、`filled_qty`、`avg_price`、`updated_at` 更新

### Requirement: pool() 访问器

系统 SHALL 提供 `pool()` 方法返回 `Option<&PgPool>`。

#### Scenario: 有持久化时返回 Some

- **WHEN** OrderManager 通过 `with_pg()` 创建，调用 `pool()`
- **THEN** 返回 `Some(&PgPool)`

#### Scenario: 无持久化时返回 None

- **WHEN** OrderManager 通过 `new()` 创建，调用 `pool()`
- **THEN** 返回 `None`

### Requirement: Sqlx 迁移

系统 SHALL 在 `src/trading-engine/core/migrations/` 目录下提供 sqlx 迁移文件。

#### Scenario: 001 号迁移创建 orders 表

- **WHEN** 执行 `sqlx migrate run`
- **THEN** `001_create_orders.sql` 创建 `orders` 表（含全部 14 列 + client_order_id UNIQUE 约束）

#### Scenario: 002 号迁移创建 idempotency_keys 表

- **WHEN** 执行 `sqlx migrate run`
- **THEN** `002_create_idempotency_keys.sql` 创建 `idempotency_keys` 表（含 client_order_id PK、order_id FK、created_at）

### Requirement: 字段更新辅助方法

系统 SHALL 提供 `update_order_fields()` 内部方法，按需更新 orders 表的指定字段。

#### Scenario: 批量更新多个字段

- **WHEN** 订单状态从 Submitted → PartialFill
- **THEN** status、filled_qty、remaining_qty、updated_at 在同一事务中更新

#### Scenario: 字段空值处理

- **WHEN** avg_price 为 None
- **THEN** orders 表对应行 avg_price 列设为 NULL
