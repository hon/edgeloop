## Why

Phase 1 目录重构的最后一步——将已验证的 `shared/telemetry` 包接入实际运行的 Scanner 服务，实现端到端的可观测性覆盖。Scanner 是目前主要的后端服务，接入后立即获得分布式追踪和 Prometheus 指标暴露能力。

## What Changes

- 将 `@hon/trading-agents/telemetry` 添加为 Scanner 的运行时依赖
- 在 Scanner 启动时调用 `initialize({ serviceName: 'scanner', systemMetrics: true })` 初始化 OTEL SDK
- 在创建 Fastify 实例后调用 `setupTelemetry(app)` 注册追踪/指标钩子
- `GET /metrics` 端点暴露 Prometheus 格式指标（含请求计数、延迟、系统指标）
- 所有响应头自动注入 `x-trace-id`，串联前端到后端的调用链

## Capabilities

### New Capabilities
- `scanner-observability`: Scanner 服务的 OpenTelemetry 可观测性（追踪 + 指标 + 自检）

### Modified Capabilities

无。`shared/telemetry` 包本身已有完整 spec，此次仅将其接入服务。

## Impact

| 项 | 说明 |
|---|------|
| 代码 | `src/strategy-signal/scanner/server/index.ts` 增加 ~5 行初始化代码 |
| 依赖 | `@hon/trading-agents/telemetry` 加入 Scanner 的 `dependencies` |
| 运行时 | 新增 `/metrics` 端点，`x-trace-id` 响应头 |
| 风险 | 零——telemetry 包已在隔离环境中经过 36 条测试验证 |
