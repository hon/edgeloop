## Why

P2.3b-e 完成了交易引擎核心的类型体系、状态机、风控链、PaperBroker、PG 持久化——但所有这些能力都锁在 Rust 库中，上层（TypeScript 编排层 / 前端）无法调用。需要启动 gRPC 服务将 TradingEngine 能力暴露为网络接口，使 Orchestrator 和前端可以通过 gRPC 调用执行下单、撤单、查询等操作。

## What Changes

- **TradingEngine gRPC 服务实现** — 在 `server/` 模块中实现 tonic `TradingEngine` trait，将 5 个 RPC 方法分发到 `OrderManager` 和 `BrokerRegistry`
- **二进制入口** — 新增 `src/bin/server.rs`（或通过 `[[bin]]` 目标），启动 tonic gRPC server，支持配置化端口和优雅关闭
- **PM2 配置** — 新增/更新 `ecosystem.config.js` 中的 trading-engine 服务条目
- **telemetry 模块初始化** — 在 server 启动时初始化 tracing-subscriber，统一日志和指标

## Capabilities

### New Capabilities

- `trading-engine--server`: TradingEngine gRPC server 实现，包含 5 个 RPC handler 的 dispatch、server 生命周期管理、配置加载、graceful shutdown

### Modified Capabilities

（无——proto 定义和核心类型已在之前 Phase 完成，本次不修改 spec 级行为）

## Impact

- `src/trading-engine/core/` — 新增 `server/` 子模块 + `src/bin/server.rs` 二进制入口
- `Cargo.toml` — 需新增 `[[bin]]` 目标，添加 `clap`（配置解析）和 `tracing-subscriber`（日志初始化）依赖
- `ecosystem.config.js` — 新增 trading-engine 服务配置（端口、重启策略、环境变量）
- 无 proto 变更（`trading-engine.proto` 保持现有 5 RPC 定义）
