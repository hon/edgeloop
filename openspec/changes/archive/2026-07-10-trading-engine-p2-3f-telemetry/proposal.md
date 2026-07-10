## Why

Rust 交易引擎目前完全游离在项目的可观测性体系之外。gRPC server 已启动运行，但无任何指标暴露（请求量、延迟、错误率），无 trace 上下文传播，无法调试性能问题或监控生产状态。TypeScript 侧已有 `shared/telemetry` 基础设施（Prometheus 指标、gRPC 拦截器、trace 传播），Rust 侧需要对称实现。

## What Changes

- **telemetry 模块实现** — 替代当前空占位，提供 Prometheus 指标注册表、指标采集端点和 tracing 初始化
- **gRPC 拦截器** — 在 tonic server 侧添加 UnarySvc 拦截器，记录请求计数、延迟直方图
- **关键路径埋点** — `OrderManager::execute_order`、`RiskChain::pre_check` 等关键操作添加 `#[instrument]` span
- **metrics HTTP endpoint** — 在独立端口（默认 50052）提供 `/metrics` HTTP 端点

## Capabilities

### New Capabilities

- `trading-engine--telemetry`: 交易引擎可观测性，包含 Prometheus 指标注册、gRPC 拦截器、tracing span 埋点、metrics HTTP 端点

### Modified Capabilities

（无）

## Impact

- `src/trading-engine/core/src/telemetry/mod.rs` — 重写为完整实现
- `src/trading-engine/core/src/bin/server.rs` — 启动 metrics server + 注册拦截器
- `Cargo.toml` — 新增 `prometheus` 依赖
- 新增 `src/trading-engine/core/src/telemetry/metrics.rs` — 指标注册
- 新增 `src/trading-engine/core/src/telemetry/interceptor.rs` — gRPC 拦截器
