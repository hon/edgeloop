## 1. 依赖与配置

- [ ] 1.1 在 `Cargo.toml` (workspace) 的 `[workspace.dependencies]` 中新增 `clap = { version = "4", features = ["derive"] }`
- [ ] 1.2 在 `src/trading-engine/core/Cargo.toml` 新增 `[[bin]]` 目标 + clap workspace 依赖 + tracing-subscriber JSON 格式支持

## 2. Server 模块实现（lib 公开子模块）

- [ ] 2.1 创建 `src/trading-engine/core/src/server/mod.rs`：定义 `TradingEngineService` struct，持有 `OrderManager` + `BrokerRegistry` + `PgPool`（可选）
- [ ] 2.2 实现 tonic `TradingEngine` trait：`execute_order` → 解析 `ExecuteOrderRequest` 为 `CreateOrderParams` → 调用 `OrderManager::execute_order()` → 返回 `OrderReply`
- [ ] 2.3 实现 `cancel_order` RPC handler
- [ ] 2.4 实现 `get_order` RPC handler
- [ ] 2.5 实现 `get_positions` RPC handler
- [ ] 2.6 实现 `get_account` RPC handler
- [ ] 2.7 实现 proto 类型 ↔ 核心类型的转换辅助函数（`CreateOrderParams` 构建 / `OrderStatus` 转 `proto::OrderStatus` / Decimal 序列化）

## 3. 二进制入口

- [ ] 3.1 创建 `src/trading-engine/core/src/bin/server.rs`：clap CLI 解析（--port / --pg-url / --log-format）
- [ ] 3.2 实现 tracing-subscriber 初始化（default=human，--log-format json=JSON）
- [ ] 3.3 实现 PG 连接池初始化（--pg-url 可选，不存在则无 PG 持久化）
- [ ] 3.4 实现 tonic server 启动 + graceful shutdown（SIGINT → shutdown signal → drain requests）

## 4. PM2 配置

- [ ] 4.1 更新 `ecosystem.config.js`：新增 `trading-engine` 服务条目（cwd、script、args、auto-restart、kill_timeout）

## 5. 测试与验证

- [ ] 5.1 创建 `tests/server.rs`：TradingEngineService handler 单元测试（mock OrderManager，验证 RPC round-trip）
- [ ] 5.2 `cargo build` + `cargo test` 全部通过
