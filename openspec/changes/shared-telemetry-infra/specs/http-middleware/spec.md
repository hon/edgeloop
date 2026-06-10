## ADDED Requirements

### Requirement: Fastify 中间件

系统 SHALL 提供 Fastify 插件形式的 HTTP 中间件，自动为每个请求创建根 Span 并采集基础指标。

- 中间件 SHALL 在每个请求的 `onRequest` 钩子中创建根 Span
- Span 名称 SHALL 为 `{method} {path}`（如 `GET /api/scan`）
- 中间件 SHALL 将 `trace_id` 通过 `reply.header('x-trace-id', traceId)` 返回给客户端
- 中间件 SHALL 在请求完成时自动结束 Span 并记录状态码
- 中间件 SHALL 自动使用 `createRequestTracker()` 记录 `http_requests_total` 和 `http_request_duration_ms`
- 提供 `fastifyTelemetryPlugin` 导出一个 Fastify 插件函数

#### Scenario: 请求自动创建根 Span

- **WHEN** Fastify 收到 `GET /api/scan` 请求
- **THEN** 创建名为 `GET /api/scan` 的根 Span，响应头中包含 `x-trace-id`

#### Scenario: 请求完成时记录指标

- **WHEN** Fastify 请求处理完成（状态码 200）
- **THEN** `http_requests_total{method="GET",path="/api/scan",status="200"}` 增 1

#### Scenario: 请求失败时仍然记录指标

- **WHEN** Fastify 请求处理返回 500
- **THEN** `http_requests_total{method="GET",path="/api/scan",status="500"}` 增 1，Span 状态标记为 `ERROR`

### Requirement: 独立 HTTP Metrics 端点

系统 SHALL 提供创建 `/metrics` 端点的辅助函数，用于 Prometheus 拉取。

- 提供 `registerMetricsRoute(fastify)` 函数，在 Fastify 实例上注册 `GET /metrics` 路由
- `/metrics` 端点 SHALL 返回 `Content-Type: text/plain; version=0.0.4`
- `/metrics` 端点 SHALL 返回所有已注册指标的 Prometheus 文本格式

#### Scenario: GET /metrics 返回指标

- **WHEN** Fastify 收到 `GET /metrics` 请求
- **THEN** 返回 200，Content-Type 为 `text/plain; version=0.0.4`，body 为 Prometheus 文本格式
