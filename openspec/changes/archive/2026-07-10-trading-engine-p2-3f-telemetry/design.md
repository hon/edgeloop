## Context

`trading-engine` gRPC server 已在 P2.3f 中实现为独立二进制，但无可观测性。TypeScript 侧使用 `prom-client` + `shared/telemetry` 收集指标和 trace。Rust 侧需要等效但独立的实现。

现有基础设施：
- `tonic` 支持 `Layer` / interceptor 机制
- `tracing` / `tracing-subscriber` 已引入（含 json feature）
- `telemetry/` 模块为空占位
- `prometheus` Rust crate 成熟稳定

## Goals / Non-Goals

**Goals:**
- Prometheus 指标注册表 + 4 个核心指标：请求计数、活跃请求 gauge、延迟直方图、订单状态计数
- gRPC 拦截器自动记录指标
- tracing `#[instrument]` 埋点（关键路径）
- HTTP `/metrics` 端点（独立端口，使用 tokio TCP 直写 HTTP 响应，零依赖）
- 二进制启动时自动初始化

**Non-Goals:**
- 不实现 OpenTelemetry 导出（后续 Phase）
- 不实现日志结构化/日志聚合（已有 tracing-subscriber JSON）
- 不对接 `shared/telemetry/grpc-interceptor.ts`（TypeScript/Rust 各自独立）

## Decisions

### D1: prometheus crate + tokio TCP HTTP
用 `prometheus` crate 管理指标，tokio `TcpListener` 直写 HTTP 200 响应，零额外依赖。

### D2: tonic interceptor layer
`Tower` 的 `Layer` trait 为每个请求注入指标拦截，兼容 tonic 的 ServiceBuilder 模式。

### D3: 独立 metrics 端口
默认 50052，与 gRPC 端口（50051）分离。生产环境可通过反向代理访问 `/metrics`。

## Risks / Trade-offs
- 内联 HTTP server 不处理并发（metrics 请求极少，tokio accept 天然并发）
- metrics 无认证（与 gRPC 一致，生产环境通过反向代理控制）
