## Context

OrderManager 当前完全在内存中（`HashMap<String, OrderStateMachine>`），PG 模块仅 5 行占位注释。Workspace Cargo.toml 无 PG 依赖。broker-gateway-architecture.md §4.3 和 §4.5 已定义 OrderManager 持久化和崩溃恢复的设计框架。

当前 OrderManager 结构：

```rust
pub struct OrderManager {
    orders: HashMap<String, OrderStateMachine>,
    risk_chain: Option<Arc<RiskChain>>,
}
```

execute_order() 只做风控预检 + 内存暂存，不持久化、不提交 Broker。

## 目标 / 非目标

**目标：**
1. 为 OrderManager 增加可选的 PostgreSQL 持久化后端（通过 `PgPool` 注入，不破坏无持久化用法）
2. 幂等保护：PG 唯一约束防止 `client_order_id` 重复
3. 崩溃恢复：进程启动时从 PG 加载非终态订单
4. 状态同步：状态变更（fill/cancel/reject/expire）自动持久化到 PG
5. sqlx 迁移：管理 `orders` 和 `idempotency_keys` 表结构

**非目标：**
- 不实现 gRPC server（P2.3f）
- 不实现实盘 Broker Adapter（Phase 3）
- 不实现 TS 编排层 `services/live-trading/`（Phase 2.4）
- 不实现持仓/账户持久化（Phase 2.5+）

## 决策

### D1: PG 客户端 — sqlx over tokio-postgres

| 方案 | 优势 | 劣势 |
|------|------|------|
| **sqlx** | 编译期 SQL 校验、连接池内置、迁移管理、async | 依赖 sqlx-cli for migration |
| **tokio-postgres** | 更底层、无额外编译期开销 | 需手动管理连接池（deadpool）、无迁移工具 |
| **diesel** | ORM 映射完备 | 同步阻塞、启动慢、对简单 CRUD 过度设计 |

**结论**：选用 `sqlx` + `postgres` feature。理由：编译期 SQL 校验对资金安全操作有价值；内置连接池减少样板代码；迁移管理开箱即用。

### D2: OrderManager 设计 — 可选持久化 (Option<PgPool>)

OrderManager 保持 `pub struct OrderManager` 不变，新增 `pg: Option<PgPool>` 字段：

- `OrderManager::new()` — 无持久化（向后兼容）
- `OrderManager::with_pg(pool)` — 带持久化
- 全部持久化操作包裹在 `if let Some(ref pool) = self.pg { ... }` 中

理由：保持 P2.3b 用户的现有代码不变；测试中可自由选择是否启用 PG。

### D3: 表设计 — 单 orders 表 + idempotency_keys 表

**orders 表**：记录订单的完整生命周期，每次状态变更追加写入（append-only）

| 列 | 类型 | 说明 |
|----|------|------|
| id | UUID (PK) | 自增主键 |
| client_order_id | UUID (UNIQUE) | 幂等键，全局唯一 |
| exchange_order_id | VARCHAR | Broker 返回的交易所 ID |
| symbol | VARCHAR | 标的 |
| side | VARCHAR | Buy/Sell |
| order_type | VARCHAR | Market/Limit/StopMarket/StopLimit |
| quantity | NUMERIC | 下单数量 |
| price | NUMERIC | 价格（市价单 NULL） |
| status | VARCHAR | OrderStatus 序列化 |
| filled_qty | NUMERIC | 已成交数量 |
| avg_price | NUMERIC | 成交均价 |
| error | TEXT | 拒绝/错误原因 |
| created_at | TIMESTAMPTZ | 创建时间 |
| updated_at | TIMESTAMPTZ | 最后修改时间 |

**idempotency_keys 表**：幂等键 → client_order_id 映射

| 列 | 类型 | 说明 |
|----|------|------|
| client_order_id | UUID (PK) | 幂等键 |
| order_id | UUID | 关联的 orders.id |
| created_at | TIMESTAMPTZ | 创建时间 |

理由：将幂等键与订单数据分离，未来可独立扩展（如 TTL 清理）。

### D4: 崩溃恢复流程

```
进程启动 → 
  1. pg.load_non_terminal_orders()  // 加载非终态订单
  2. group_by_exchange()             // 按交易所分组
  3. for each group → broker.get_orders(order_ids)  // 同步交易所状态
  4. update_local_orders()           // 更新本地 HashMap + PG
  5. recover_active_orders_from_memory()  // 加载到 OrderManager
```

### D5: Order 状态序列化

使用 `serde` + `serde_json` 将 `OrderStatus` 枚举序列化为 JSON 字符串存储在 PG 的 `status` 列。

优点：OrderStatus 枚举变体有带 payload（如 Submitted { exchange_order_id }），JSON 可以自然保存带数据的变体。避免多列 nullable 的"行列转置"问题。

## 风险 / 权衡

| 风险 | 缓解措施 |
|------|---------|
| sqlx-cli 作为迁移工具需独立安装 | 将迁移文件写在 `pg/migrations/` 目录下，使用 `sqlx::migrate!()` 宏在代码中内嵌 SQL |
| 集成测试需要真实的 PG 实例 | 使用 `sqlx::test` 或 docker-compose 的 PG 实例，测试数据库名加上 `_test` 后缀 |
| 序列化 OrderStatus 为 JSON 后无法 SQL 查询 status 子字段 | 当前无此需求；未来可通过添加冗余列解决 |
| 持久化增加 execute_order 延迟 | 单行 INSERT 在本地 PG 中耗时 <1ms，在风控+Broker 调用链路中可忽略 |
| PgPool 克隆开销 | PgPool 内部是 Arc，clone 是廉价的引用计数操作 |
