---
status: deprecated
deprecated_at: 2026-06-23
deprecated_reason: "Scanner 代码已迁至 src/services/scanner/，内容已被 shared--telemetry + services--scanner/spec.md 覆盖"
superseded_by: "shared--telemetry/spec.md"
---

# Scanner 可观测性规范

> 代码位置：`src/services/scanner/`（原 `src/apps/scanner/`，2026-06-23 迁入 services/ 层）。

## 概述

Scanner 服务的可观测性由 `shared/telemetry` 包提供，涵盖分布式追踪（OpenTelemetry）和 Prometheus 指标暴露。

## Requirements

### Requirement: Scanner Telemetry 初始化

Scanner 服务 SHALL 在启动时初始化 OpenTelemetry SDK 和 Prometheus 指标。

- 调用 `initialize({ serviceName: 'scanner', systemMetrics: <env> })` SHALL 注册全局 TracerProvider
- 系统指标的启用 SHALL 由 `TELEMETRY_SYSTEM_METRICS` 环境变量控制（默认不启用）
- 多次初始化 SHALL 为幂等操作

#### Scenario: 启动时初始化 OTEL

- **WHEN** Scanner 启动，`main()` 执行
- **THEN** 全局 TracerProvider 已注册，`@opentelemetry/api` 的 `trace.getTracer()` 可获取有效 Tracer

### Requirement: Fastify 遥测钩子

Scanner 的 Fastify 实例 SHALL 注册 `setupTelemetry(app)` 钩子。

- 每个请求 SHALL 创建名为 `{method} {path}` 的根 Span
- 每个响应 SHALL 包含 `x-trace-id` 头
- 每个请求 SHALL 记录 `http_requests_total` 计数器和 `http_request_duration_ms` 直方图

#### Scenario: 请求携带 x-trace-id

- **WHEN** 客户端请求 `GET /health`
- **THEN** 响应头包含 `x-trace-id`，值为 32 字符小写十六进制

#### Scenario: /metrics 暴露指标

- **WHEN** 客户端请求 `GET /metrics`
- **THEN** 返回 200，Content-Type 为 `text/plain; version=0.0.4`，body 包含 `http_requests_total` 等指标
