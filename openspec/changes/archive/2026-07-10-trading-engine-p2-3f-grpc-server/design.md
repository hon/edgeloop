## Context

当前 `trading-engine-core` 是纯库 crate，所有交易引擎能力（OrderManager、BrokerRegistry、PaperBroker、PG 持久化）只对 Rust 代码可见。proto 文件已定义了 5 个 RPC，`pb` 模块通过 `tonic::include_proto!` 生成 Rust 类型。需要在同一 crate 中新增二进制目标，启动 tonic gRPC server，将库能力暴露为网络接口。

已有基础设施：
- proto 位于 `src/trading-engine/core/proto/trading-engine.proto`（5 RPC 方法）
- `tonic`、`prost`、`tokio` 已在 workspace 依赖中
- `trading-engine-core` 是单一 library crate（无 binary target）
- `ecosystem.config.js` 管理项目 PM2 进程

## Goals / Non-Goals

**Goals:**
- `server/` 模块实现 `TradingEngine` trait（tonic），5 个 RPC handler 分别分派到 OrderManager / BrokerRegistry
- `src/bin/server.rs` 二进制入口：配置加载（端口等）、tracing-subscriber 初始化、tonic server 启动、graceful shutdown
- `ecosystem.config.js` 追加 trading-engine 服务条目
- 保持向后兼容——binary 可独立启动/停止，不影响现有库 API

**Non-Goals:**
- 不修改 proto 定义（5 RPC 方法保持不动）
- 不实现真实交易所 Broker Adapter（使用 PaperBroker 模拟）
- 不实现认证/鉴权（后续 Phase 补充）
- 不引入新的 gRPC 拦截器或中间件层

## Decisions

### D1: 同一 crate binary 而非独立 package

**选择**：在 `trading-engine-core` 中新增 `[[bin]]` 目标，`src/bin/server.rs` 作为入口。

**理由**：服务粒度三问——不需要独立扩缩容、不需要独立部署节奏、不需要进程级故障隔离（它就是交易引擎本身）。归入已有 crate，避免 nanoservice。

**替代方案**：新建 `trading-engine-server` 独立 package → 拒绝，过于沉重。

### D2: server 模块作为 lib 的公开子模块

**选择**：`src/trading-engine/core/src/server/` 作为 lib crate 的公开模块，`TradingEngineService` struct 在 lib 中定义，binary 入口只负责构造 + 启动。

**理由**：单元测试可直接测试 server 逻辑（无需启动二进制），且其他 binary（如未来可能的 admin CLI）可复用 service 构建代码。

### D3: 配置通过 CLI args（clap）而非环境变量

**选择**：使用 `clap` 解析命令行参数，支持 `--port`（默认 50051）、`--pg-url`（可选 PG 连接串）。

**理由**：PM2 生态中通过 `args` 传参最自然。环境变量作为 fallback（`TRADING_ENGINE_PORT`）。

### D4: Graceful shutdown 通过 tokio signal

**选择**：`tokio::signal::ctrl_c()` 监听 SIGINT，触发 `OrderManager` 持久化状态后关闭 server。

**理由**：标准 tonic graceful shutdown 模式，与 PM2 的 `kill_timeout` 配合良好。

### D5: 日志使用 tracing-subscriber 的 JSON 格式（生产环境）

**选择**：默认 human-readable（开发），通过 `--log-format json` 切换 JSON 输出（生产）。

**理由**：PM2 环境中 JSON 日志便于集中采集（如 ELK）。

## Risks / Trade-offs

- [Risk] binary 与 lib 共享同一 `Cargo.toml`，dev 构建时 binary 拖入更多依赖（clap 等）→ 可接受，clap 是轻量库
- [Risk] 当前 PaperBroker 为内存模拟，真实 Broker 尚未接入 → server 可正常启动和响应，功能等价于"仿真模式"
- [Risk] 无认证 → 生产部署时必须前置反向代理（如 nginx）做认证，或后续 Phase 补充
