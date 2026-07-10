## ADDED Requirements

### Requirement: 订单持久化存储

系统 SHALL 支持将订单数据持久化到 PostgreSQL。

#### Scenario: execute_order 持久化新订单

- **WHEN** 调用 `OrderManager::execute_order()` 且 OrderManager 配置了 `PgPool`
- **THEN** 订单以 JSON 序列化格式写入 `orders` 表，包含 client_order_id、symbol、side、quantity、status 等全部字段

#### Scenario: 无持久化配置时不下沉

- **WHEN** 调用 `OrderManager::execute_order()` 且 OrderManager 未配置 `PgPool`
- **THEN** 订单仅在内存中，不下沉到 PG

#### Scenario: 状态变更同步持久化

- **WHEN** 订单状态变更（update_fill / cancel_order / reject_order / expire_order）
- **THEN** 对应 orders 行的 status 和 updated_at 同步更新到 PG

### Requirement: orders 表结构

系统 SHALL 在 PostgreSQL 中创建 `orders` 表存储全量订单快照（append-only 语义，每次状态变更覆盖最新状态）。

`orders` 表 SHALL 包含以下列：

| 列名 | 类型 | 约束 | 说明 |
|------|------|------|------|
| id | UUID | PK, DEFAULT gen_random_uuid() | 内部主键 |
| client_order_id | UUID | UNIQUE NOT NULL | 客户端幂等键 |
| symbol | VARCHAR(50) | NOT NULL | 标的代码 |
| side | VARCHAR(10) | NOT NULL | Buy/Sell |
| order_type | VARCHAR(20) | NOT NULL | Market/Limit/StopMarket/StopLimit |
| quantity | NUMERIC(30,8) | NOT NULL | 下单数量 |
| price | NUMERIC(30,8) | NULL | 限价（市价单为 NULL） |
| status_json | JSONB | NOT NULL | OrderStatus 枚举序列化 |
| filled_qty | NUMERIC(30,8) | DEFAULT 0 | 已成交数量 |
| avg_price | NUMERIC(30,8) | NULL | 成交均价 |
| exchange_order_id | VARCHAR(100) | NULL | 交易所订单 ID |
| error_text | TEXT | NULL | 拒绝/错误原因 |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | 创建时间 |
| updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | 最后修改时间 |

#### Scenario: orders 表包含所有列

- **WHEN** 执行 `\d orders`
- **THEN** 表包含全部 14 列，类型和约束符合设计

#### Scenario: client_order_id 唯一约束

- **WHEN** 尝试插入重复的 `client_order_id`
- **THEN** PG 返回唯一约束违反错误

### Requirement: idempotency_keys 表

系统 SHALL 在 PostgreSQL 中创建 `idempotency_keys` 表跟踪所有已处理的幂等键。

`idempotency_keys` 表 SHALL 包含：

| 列名 | 类型 | 约束 | 说明 |
|------|------|------|------|
| client_order_id | UUID | PK | 幂等键 |
| order_id | UUID | NOT NULL REFERENCES orders(id) | 关联的订单 ID |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | 创建时间 |

#### Scenario: 幂等键表可查询

- **WHEN** 订单创建后查询 `idempotency_keys`
- **THEN** 该订单的 `client_order_id` 和 `order_id` 可查到

#### Scenario: 幂等键唯一约束

- **WHEN** 重复的 `client_order_id` 尝试插入 `idempotency_keys`
- **THEN** 返回唯一约束违反错误

### Requirement: 幂等保护

系统 SHALL 在 `execute_order()` 中执行幂等检查：若 `client_order_id` 已存在于 `idempotency_keys`，返回已存在的订单状态而非重复执行。

#### Scenario: 幂等键已存在时返回已有订单

- **WHEN** 使用已存在的 `client_order_id` 调用 `execute_order()`
- **THEN** 返回 `Ok(OrderStatus)` 且状态为已存在的订单状态

#### Scenario: 幂等键不存在时正常执行

- **WHEN** 使用新的 `client_order_id` 调用 `execute_order()`
- **THEN** 正常执行风控 → 暂存 → 持久化全链路

### Requirement: 崩溃恢复

系统 SHALL 支持 `OrderManager::recover()` 方法，从 PG 加载非终态订单到内存。

#### Scenario: 无待恢复订单

- **WHEN** 所有订单均为终态或 orders 表为空，调用 `recover()`
- **THEN** OrderManager 内部 orders HashMap 为 Empty（无新增条目）

#### Scenario: 有待恢复的 Pending 订单

- **WHEN** orders 表中存在 status_json → status_json 中 status.kind() 非终态的订单
- **THEN** `recover()` 将这些订单加载到 OrderManager 的 orders HashMap 中

#### Scenario: 恢复后订单状态正确

- **WHEN** `recover()` 加载了一个 Filled 状态的订单
- **THEN** 该订单不被视为"待恢复"（终态订单不加载）

### Requirement: SQL 迁移文件

系统 SHALL 提供 sqlx 兼容的 SQL 迁移文件，版本化创建 `orders` 和 `idempotency_keys` 表。

#### Scenario: 迁移按序执行

- **WHEN** 执行 `sqlx migrate run`
- **THEN** `orders` 表存在且包含所有设计列，`idempotency_keys` 表存在

#### Scenario: 幂等迁移

- **WHEN** 迁移已执行过，再次执行 `sqlx migrate run`
- **THEN** 不产生错误（sqlx 自动跟踪已执行的迁移）

### Requirement: 持久化 OrderManager 构造

系统 SHALL 支持通过 `OrderManager::with_pg(pool: PgPool)` 创建持久化可达的 OrderManager 实例。

#### Scenario: with_pg 创建成功

- **WHEN** 调用 `OrderManager::with_pg(pg_pool: PgPool)`
- **THEN** 返回的 OrderManager 实例可通过 `pool()` 方法访问到 PgPool
