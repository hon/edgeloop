# 共享层 — 可观测性基础设施

> 记录 `src/shared/telemetry/`（`@hon/edgeloop/telemetry`）的公共 API 契约和设计决策。基于 OpenTelemetry SDK + Prometheus，为所有 Fastify 服务提供统一的追踪、指标和遥测能力。

## ADDED Requirements

### Requirement: 初始化生命周期

系统 SHALL 提供 `initialize(opts)` 函数，在服务启动时注册全局 OpenTelemetry 提供器。

**入口:** `@hon/edgeloop/telemetry` → `initialize`

#### Scenario: 标准初始化

- **WHEN** 服务端调用 `initialize({ serviceName: 'scanner' })`
- **THEN** 全局 NodeTracerProvider 已注册，`@opentelemetry/api` 的 `trace.getTracer()` 可获取有效 Tracer

#### Scenario: 幂等初始化

- **WHEN** `initialize` 被多次调用
- **THEN** 第二次及后续调用被静默忽略（不重复注册提供器、不覆盖配置）

#### Scenario: 可选 OTLP 导出

- **WHEN** 传入 `exporterEndpoint` 参数
- **THEN** 系统添加 BatchSpanProcessor 将 Span 导出到指定 OTLP HTTP 端点
- **AND** 若 `@opentelemetry/exporter-trace-otlp-http` 未安装，打印警告并静默继续

#### Scenario: 采样率控制

- **WHEN** 传入 `samplingRatio: 0.1`
- **THEN** 使用 `TraceIdRatioBasedSampler` 以 10% 概率采样

#### Scenario: 系统指标

- **WHEN** `systemMetrics: true`
- **THEN** 注册 `process_memory_heap_bytes` 和 `process_cpu_seconds_total` 两个 Prometheus Gauge 指标

### Requirement: 追踪上下文管理

系统 SHALL 提供基于 `AsyncLocalStorage` 的追踪上下文传播机制。

**入口:** `runInSpan`, `runInSpanAsync`, `enterSpan`, `getTraceId`, `getCurrentSpan`

#### Scenario: 同步 Span 包装

- **WHEN** 调用 `runInSpan('operation', syncFn)`
- **THEN** 系统创建名为 `'operation'` 的 Span，在 ALS 上下文中执行 `syncFn`，结束后结束 Span
- **AND** 若 `syncFn` 抛出异常，Span 记录 `EXCEPTION` 事件

#### Scenario: 异步 Span 包装

- **WHEN** 调用 `runInSpanAsync('operation', asyncFn)`
- **THEN** 系统创建 Span，在 ALS 中执行 asyncFn，在 Promise resolve/reject 后正确结束 Span
- **AND** 错误时记录 `EXCEPTION` 事件

#### Scenario: 上下文读取

- **WHEN** 在任何 `runInSpan` / `runInSpanAsync` 回调内部调用 `getTraceId()`
- **THEN** 返回当前 Span 的 32 字符十六进制 traceId
- **AND** 在 ALS 上下文之外调用时返回空字符串

#### Scenario: 手动 Span 注入

- **WHEN** Fastify 插件在 `onRequest` 钩子中创建 Span
- **THEN** 通过 `enterSpan(span)` 将 Span 注入 ALS 上下文，使后续异步处理函数可通过 `getTraceId()` / `getCurrentSpan()` 访问

### Requirement: Trace ID 工具

系统 SHALL 提供 W3C Trace Context 标准的 trace ID 生成和解析工具。

**入口:** `generateTraceId`, `generateSpanId`, `parseTraceParent`, `formatTraceParent`

#### Scenario: trace ID 生成

- **WHEN** 调用 `generateTraceId()`
- **THEN** 返回 32 字符（16 字节）小写十六进制字符串，使用 `crypto.getRandomValues` 生成

#### Scenario: traceparent 解析

- **WHEN** 调用 `parseTraceParent('00-{traceId}-{spanId}-01')`
- **THEN** 返回包含 `traceId`, `spanId`, `traceFlags` 的 `TraceContext` 对象
- **AND** 格式无效时返回 `null`

#### Scenario: traceparent 格式化

- **WHEN** 调用 `formatTraceParent({ traceId, spanId, traceFlags: '01' })`
- **THEN** 返回 `00-{traceId}-{spanId}-01` 格式字符串

### Requirement: HTTP 请求指标

系统 SHALL 提供 HTTP 请求的指标追踪能力，包含请求计数和延迟直方图。

**入口:** `createRequestTracker`

#### Scenario: 请求追踪器创建

- **WHEN** 调用 `createRequestTracker()`
- **THEN** 返回包含 `startTimer` 方法的 `RequestTracker` 对象
- **AND** 注册 `http_requests_total` Counter（标签: method, path, status）
- **AND** 注册 `http_request_duration_ms` Histogram（buckets: 5..5000ms，标签: method, path, status）

#### Scenario: 指标记录流程

- **WHEN** 请求开始调用 `tracker.startTimer()`
- **THEN** 返回闭包函数
- **AND** 在请求结束时调用此闭包 `({ method, path, statusCode })`
- **THEN** 系统递增 counter 并记录直方图延迟

### Requirement: Fastify 遥测集成

系统 SHALL 提供 Fastify 插件 `setupTelemetry(fastify)`，为 Fastify 服务自动注入追踪和指标能力。

**入口:** `setupTelemetry`

#### Scenario: 请求级 Span 创建

- **WHEN** Fastify 收到请求 `GET /api/scan`
- **THEN** `onRequest` 钩子创建名为 `"GET /api/scan"` 的 Span
- **AND** 通过 `enterSpan()` 注入 ALS 上下文
- **AND** 存储 Span 引用到 `reply` 对象（通过 Symbol key）
- **AND** 设置 `x-trace-id` 响应头

#### Scenario: 响应级 Span 结束

- **WHEN** Fastify 发送响应
- **THEN** `onResponse` 钩子从 `reply` 检索 Span
- **AND** 设置 `http.status_code` 属性
- **AND** 若 status >= 400，将 Span 状态设为 ERROR
- **AND** 结束 Span 并记录指标

#### Scenario: 错误记录

- **WHEN** 请求处理过程中抛出异常
- **THEN** `onError` 钩子调用 `span.recordException(error)`（不结束 Span — 由 onResponse 处理）

#### Scenario: /metrics 端点

- **WHEN** Fastify 收到 `GET /metrics`
- **THEN** 返回 Prometheus 文本格式指标，Content-Type: `text/plain; version=0.0.4`
- **AND** body 包含所有注册的 Counter、Histogram、Gauge 的当前值

### Requirement: gRPC 拦截器

系统 SHALL 提供 gRPC 客户端和服务端拦截器，用于跨进程的追踪上下文传播和指标记录。

**入口:** `createGrpcClientInterceptor`, `createGrpcServerInterceptor`

#### Scenario: 客户端拦截器

- **WHEN** gRPC 客户端发起调用
- **THEN** `injectMetadata()` 从 ALS 上下文读取 traceId
- **AND** 返回包含 `x-trace-id` 和 `traceparent` 的 metadata 头部
- **AND** 延迟注册 `grpc_client_duration_ms` 直方图

#### Scenario: 服务端拦截器

- **WHEN** gRPC 服务端收到请求
- **THEN** `extractMetadata(metadata)` 解析入站 `traceparent` 头部
- **AND** 回退到 `x-trace-id` 头部
- **AND** 两者均缺失时生成新 traceId
- **AND** 延迟注册 `grpc_server_duration_ms` 直方图

### Requirement: 公共 API 面

`@hon/edgeloop/telemetry` SHALL 从入口导出以下 17 个公共符号。

#### Scenario: 导出清单

- **WHEN** 导入 `@hon/edgeloop/telemetry`
- **THEN** 以下 17 个符号可用：
  - **函数（14个）**: `initialize`, `isInitialized`, `getMetrics`, `getMetricsContentType`, `generateTraceId`, `generateSpanId`, `parseTraceParent`, `formatTraceParent`, `runInSpan`, `runInSpanAsync`, `enterSpan`, `getTraceId`, `getCurrentSpan`, `createRequestTracker`, `enableSystemMetrics`, `setupTelemetry`, `registerMetricsRoute`, `createGrpcClientInterceptor`, `createGrpcServerInterceptor`
  - **接口（3个）**: `TelemetryOptions`, `TraceContext`, `RequestLabels`
  - **接口（2个，grpc 模块）**: `GrpcClientInterceptor`, `GrpcServerInterceptor`
