# 共享层 — 可观测性基础设施

> 基于 OpenTelemetry SDK + Prometheus 的可观测性基础设施，记录 `src/shared/telemetry/`（`@hon/edgeloop/telemetry`）的设计与公共 API 契约。被 Scanner、AI Orchestrator、Strategy Runner 三个服务使用。

## Purpose

定义 `src/shared/telemetry/`（`@hon/edgeloop/telemetry`）基于 OpenTelemetry SDK + Prometheus 的可观测性基础设施及公共 API 契约，被 Scanner、AI Orchestrator、Strategy Runner 三个服务使用。

## Requirements

### Requirement: 遥测初始化

`initialize(opts)` SHALL 注册全局 NodeTracerProvider 且幂等；`TelemetryOptions.serviceName` 必填，可选 `exporterEndpoint`、`samplingRatio`（默认 1.0）和 `systemMetrics`（默认 false）。`getMetrics()` SHALL 返回 Prometheus 文本格式指标。

#### Scenario: 重复初始化
- **WHEN** 多次调用 `initialize({ serviceName: 'scanner' })`
- **THEN** 仅首次生效，后续调用直接跳过

#### Scenario: 读取指标
- **WHEN** 调用 `getMetrics()`
- **THEN** 返回 Prometheus 文本格式指标，内容类型为 `text/plain; version=0.0.4`

### Requirement: 追踪上下文与请求集成

`runInSpan` / `runInSpanAsync` SHALL 将操作包装为 Span，`getTraceId` SHALL 从 AsyncLocalStorage 上下文读取当前 traceId；`setupTelemetry(fastify)` SHALL 在 `onRequest` 创建 Span、注入上下文并设置 `x-trace-id` 响应头，在 `onResponse` 记录指标并结束 Span，在 `onError` 记录异常，并注册 `GET /metrics` 路由。

#### Scenario: HTTP 请求追踪
- **WHEN** Fastify 处理一次请求
- **THEN** `onRequest` 创建 Span 并设置 `x-trace-id` 响应头，`onResponse` 记录请求指标并结束 Span

#### Scenario: gRPC 上下文传播
- **WHEN** 通过 `createGrpcClientInterceptor` / `createGrpcServerInterceptor` 发起或接收 gRPC 调用
- **THEN** 拦截器在 metadata 中注入或解析 `x-trace-id` 与 `traceparent`，缺失时生成新 traceId

## 公共 API

`@hon/edgeloop/telemetry` 导出 17 个公共符号：

### 初始化

| 函数 | 签名 | 说明 |
|------|------|------|
| `initialize` | `(opts: TelemetryOptions): void` | 注册全局 NodeTracerProvider，幂等 |
| `isInitialized` | `(): boolean` | 是否已初始化 |

### 追踪上下文

| 函数 | 签名 | 说明 |
|------|------|------|
| `runInSpan` | `<T>(name: string, fn: () => T): T` | 同步操作包装 Span |
| `runInSpanAsync` | `<T>(name: string, fn: () => Promise<T>): Promise<T>` | 异步操作包装 Span |
| `enterSpan` | `(span: Span): void` | 将现有 Span 注入 ALS 上下文 |
| `getTraceId` | `(): string` | 读取当前 traceId |
| `getCurrentSpan` | `(): Span \| undefined` | 读取当前 OTel Span |

### Trace ID 工具

| 函数 | 说明 |
|------|------|
| `generateTraceId` | 生成 32 字符十六进制 traceId |
| `generateSpanId` | 生成 16 字符十六进制 spanId |
| `parseTraceParent` | 解析 W3C `traceparent` 头 |
| `formatTraceParent` | 格式化为 W3C `traceparent` |

### 指标

| 函数 | 说明 |
|------|------|
| `createRequestTracker` | 创建 HTTP 请求跟踪器（Counter + Histogram） |
| `enableSystemMetrics` | 启用进程指标（内存/CPU） |
| `getMetrics` | 返回 Prometheus 文本格式指标 |
| `getMetricsContentType` | 返回 `text/plain; version=0.0.4` |

### 插件集成

| 函数 | 说明 |
|------|------|
| `setupTelemetry` | Fastify 插件：Span 生命周期 + 指标 + /metrics 端点 |
| `registerMetricsRoute` | 在 Fastify 实例上注册 GET /metrics |
| `createGrpcClientInterceptor` | gRPC 客户端拦截器（上下文传播 + 指标） |
| `createGrpcServerInterceptor` | gRPC 服务端拦截器（上下文传播 + 指标） |

## 配置

### TelemetryOptions

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `serviceName` | `string` | 必填 | 服务名称（如 `'scanner'`） |
| `exporterEndpoint` | `string` | 可选 | OTEL OTLP HTTP 导出端点 |
| `samplingRatio` | `number` | `1.0` | Trace 采样率 (0-1) |
| `systemMetrics` | `boolean` | `false` | 启用进程指标 |

## 初始化流程

```
initialize({ serviceName, exporterEndpoint?, samplingRatio?, systemMetrics? })
  │
  ├─ 幂等检查（已初始化则跳过）
  ├─ 创建 Resource（设置 service.name）
  ├─ 创建 NodeTracerProvider（可选采样率）
  ├─ 可选：添加 BatchSpanProcessor（OTLP HTTP）
  ├─ provider.register() → 全局 TracerProvider
  └─ 可选：enableSystemMetrics() → 注册 Prometheus Gauges
```

## 追踪

- 基于 OpenTelemetry SDK，`NodeTracerProvider` 作为全局默认
- 上下文传播通过 `AsyncLocalStorage`（无需手动传递上下文对象）
- Span 生命周期由 Fastify 插件管理（onRequest 创建 → onResponse 结束）
- 所有响应头携带 `x-trace-id`

## 指标

### HTTP 请求指标（createRequestTracker）

| 指标名 | 类型 | 标签 |
|--------|------|------|
| `http_requests_total` | Counter | method, path, status |
| `http_request_duration_ms` | Histogram | method, path, status (buckets: 5..5000ms) |

### 系统指标（enableSystemMetrics）

| 指标名 | 类型 | 说明 |
|--------|------|------|
| `process_memory_heap_bytes` | Gauge | `process.memoryUsage().heapUsed` |
| `process_cpu_seconds_total` | Gauge | 累计 user + system CPU |

### gRPC 指标（惰性注册）

| 指标名 | 类型 | 标签 |
|--------|------|------|
| `grpc_client_duration_ms` | Histogram | method, status |
| `grpc_server_duration_ms` | Histogram | method, status |

## Fastify 插件行为

`setupTelemetry(fastify)` 注册三个钩子：

| 钩子 | 行为 |
|------|------|
| `onRequest` | 创建 Span → 注入 ALS 上下文 → 设置 `x-trace-id` 头 |
| `onResponse` | 检索 Span → 设置 status 属性 → 记录指标 → 结束 Span |
| `onError` | `span.recordException(error)`（不结束 Span） |

同时注册 `GET /metrics` 路由返回 Prometheus 格式指标。

## gRPC 拦截器

| 方向 | 行为 |
|------|------|
| 客户端 | `injectMetadata()` 从 ALS 读取 traceId，返回 `x-trace-id` + `traceparent` heads |
| 服务端 | `extractMetadata(metadata)` 解析入站 traceparent，缺失时生成新 traceId |
