## 为什么

OrderManager 当前完全在内存中运行（`HashMap<String, OrderStateMachine>`），进程崩溃即丢失所有订单状态。Phase 2.3e 为交易引擎增加 PostgreSQL 持久化层，实现订单持久存储、幂等去重和崩溃恢复——这是交易引擎从"原型"走向"可运行"的关键一步。

Phase 2.3 系列已完成了状态机（P2.3b）、PaperBroker（P2.3c）、风控链（P2.3d），缺少持久化层就无法真正持有订单状态。

## 变更内容

- **`pg` 模块实现**：完整的 PostgreSQL 持久化层（PgOrderStore + PgIdempotencyStore）
- **OrderManager 持久化扩展**：execute_order/update_fill/recover 方法集成 PG 持久化
- **幂等保护**：client_order_id 唯一约束防止网络重试重复下单
- **崩溃恢复**：进程启动时从 PG 加载非终态订单并同步交易所状态
- **sqlx 依赖引入**：workspace 依赖 + 迁移文件

## Capabilities

### New Capabilities
- `trading-engine--engine--order-persistence`: OrderManager 的 PostgreSQL 持久化能力（订单 CRUD、幂等键存储、崩溃恢复）

### Modified Capabilities
- `trading-engine--engine--order-manager`: OrderManager 的能力清单新增持久化接口（`recover_active_orders()`、`persist_order()`），原有接口保持向后兼容

## 影响范围

| 范围 | 影响 |
|------|------|
| Cargo.toml (workspace) | 新增 `sqlx` workspace 依赖 |
| src/trading-engine/core/Cargo.toml | 新增 sqlx + postgres 依赖 |
| src/trading-engine/core/src/pg/ | **新建**完全实现的持久化模块（orders.rs, idempotency.rs, migrations/） |
| src/trading-engine/core/src/engine/mod.rs | OrderManager 扩展持久化方法，新增 `with_pg_pool()` 构造器和 `recover()` |
| src/trading-engine/core/src/lib.rs | 模块配置微调（如需要） |
| src/trading-engine/core/tests/ | **新增**集成测试（pg_orders.rs, recovery.rs） |
| src/trading-engine/core/README.md | 模块状态表更新 |
