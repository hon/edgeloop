## Why

Phase 1 目录重构已基本完成，但 OpenTelemetry 基础设施尚未实现。目前项目中没有任何分布式追踪、指标采集或日志关联能力。随着后续 Rust 模块、gRPC 调用、AI 编排层的引入，各服务间调用链的可见性将成为刚性需求。现在实现 `shared/telemetry/` 包可以为所有后续模块奠定可观测性基础。

## What Changes

- 新建 `src/shared/telemetry/` TypeScript 包（`@hon/trading-agents/telemetry`）
- 集成 OpenTelemetry Node.js SDK，提供分布式追踪能力
- 提供 `trace_id` 生成与上下文传播工具
- 提供 Prometheus 指标暴露的辅助函数（基于 `prom-client`）
- 提供 gRPC 拦截器（自动注入 `trace_id` 并采集调用延迟）
- 在 `pnpm-workspace.yaml` 中注册新包

**不涉及：** 本变更不修改任何现有模块的代码，只提供基础设施供后续集成。不引入 Jaeger/Grafana Tempo 等后端存储——只负责生成和传播 trace 数据。

## Capabilities

### New Capabilities
- `tracing`: 分布式追踪核心——`trace_id` 生成、Span 管理、上下文传播（`AsyncLocalStorage`）
- `metrics`: Prometheus 指标采集辅助——请求计数、延迟直方图、内存/GC 指标
- `grpc-interceptor`: gRPC 客户端/服务端拦截器——自动注入 `trace_id`、采集调用延迟
- `http-middleware`: Fastify/HTTP 中间件——自动为每个请求创建根 Span

### Modified Capabilities

无。本变更新增基础设施，不改动现有功能的行为。

## Impact

- 新增 `openspec/specs/shared-telemetry/` 下的 spec 文件
- 新增包依赖：`@opentelemetry/api`、`@opentelemetry/sdk-node`、`@opentelemetry/sdk-trace-node`、`@opentelemetry/resources`、`@opentelemetry/semantic-conventions`、`prom-client`、`@opentelemetry/instrumentation-grpc`、`@opentelemetry/instrumentation-http`
- 不影响现有模块代码（初始化入口由各 app/service 按需引入）
