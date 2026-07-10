## 1. 依赖与基础设施

- [ ] 1.1 在 workspace Cargo.toml 新增 `sqlx` workspace 依赖（features = ["runtime-tokio", "postgres", "uuid", "chrono", "migrate"]）
- [ ] 1.2 在 `trading-engine-core/Cargo.toml` 新增 `sqlx` 本地依赖
- [ ] 1.3 创建 `migrations/` 目录 + 001_create_orders.sql（14 列 + 约束）
- [ ] 1.4 创建 002_create_idempotency_keys.sql（3 列 + FK + PK）
- [ ] 1.5 在 `pg/mod.rs` 中集成 `sqlx::migrate!()` 宏

## 2. PgOrderStore 实现

- [ ] 2.1 实现 `PgOrderStore` struct 封装 PgPool + CRUD 方法（`save_order` / `load_order` / `load_non_terminal_orders` / `update_status`）
- [ ] 2.2 实现 `OrderStatus` → JSONB 序列化/反序列化（通过 serde_json）
- [ ] 2.3 实现 `IdempotencyStore` struct（`check` / `register` / `remove`）
- [ ] 2.4 在 `pg/mod.rs` 中公开 PgOrderStore + IdempotencyStore

## 3. OrderManager 持久化扩展

- [ ] 3.1 新增 `pg: Option<PgPool>` 字段 + `with_pg(pool, risk_chain)` 构造器
- [ ] 3.2 `execute_order()` 集成幂等检查 + 持久化写入（if Some）
- [ ] 3.3 状态变更方法（update_fill / cancel / reject / expire）集成 PG 同步
- [ ] 3.4 实现 `recover()` 从 PG 加载非终态订单
- [ ] 3.5 实现 `persist_order()` 内部方法

## 4. 测试

- [ ] 4.1 `PgOrderStore` 测试：save + load + update 全链路（无 PG 时跳过）
- [ ] 4.2 `IdempotencyStore` 测试：check + register + 重复检测
- [ ] 4.3 `OrderManager` 持久化集成测试：execute → persist → recover
- [ ] 4.4 `recover()` 测试：有/无可恢复订单

## 5. 文档

- [ ] 5.1 更新 `README.md` 模块状态表（pg → ✅ + 新增 API 概览）
- [ ] 5.2 验证 cargo build + cargo test 全部通过
