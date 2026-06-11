## Context

Scanner 服务（`src/strategy-signal/scanner/`）是项目当前最成熟的后端服务，使用 Fastify 框架。`shared/telemetry` 包已完成开发和独立测试，需接入 Scanner 形成端到端可观测性。

## Goals / Non-Goals

**Goals:**
- Scanner 启动时调用 `initializeTelemetry()` 初始化 OTEL SDK
- 通过 `setupTelemetry(app)` 注册 Fastify 钩子（自动 Span、`x-trace-id`、请求指标）
- `GET /metrics` 暴露 Prometheus 文本格式指标
- 通过环境变量控制是否启用系统指标 (`TELEMETRY_SYSTEM_METRICS`)

**Non-Goals:**
- 不引入 OTLP 导出（`shared/telemetry` 已支持但默认不启用）
- 不修改 Scanner 现有的路由或业务逻辑
- 不添加新配置项——使用 `shared/telemetry` 的默认行为

## Decisions

| 决策 | 选择 | 理由 |
|------|------|------|
| 初始化时机 | `main()` 开头，数据源连接之前 | 确保所有 span 和指标从请求入口即生效 |
| 系统指标 | 可选，通过环境变量控制 | 默认不开启，避免开发环境产生不必要的指标开销 |
| 集成方式 | `setupTelemetry(app)` 而非 `app.register()` | 避免 Fastify 封装隔离导致钩子不传播 |

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| prom-client 全局注册表可能与其他测试冲突 | `shared/telemetry` 的 metrics 模块在测试中调用 `register.clear()` 已处理 |
| `/metrics` 端点暴露运行时信息 | 仅在内部网络暴露；生产环境可通过反向代理控制访问 |
