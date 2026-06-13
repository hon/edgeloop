# @hon/trading-agents/telemetry

基于 OpenTelemetry 的可观测性基础设施包。提供分布式追踪、Prometheus 指标采集、Fastify 插件集成、gRPC 拦截器和 Trace Context 传递能力。

## 快速开始

```bash
pnpm --filter @hon/trading-agents/telemetry build
pnpm --filter @hon/trading-agents/telemetry test
```

### 在 Fastify 服务中使用

```ts
import Fastify from 'fastify'
import { initialize, setupTelemetry } from '@hon/trading-agents/telemetry'

// 1. 初始化 OpenTelemetry（幂等）
initialize({
  serviceName: 'scanner',
  samplingRatio: 0.1,
  systemMetrics: true,
})

const app = Fastify({ logger: true })

// 2. 注册遥测插件（自动 Span、x-trace-id、/metrics 端点）
setupTelemetry(app)

app.get('/health', async () => ({ status: 'ok' }))
await app.listen({ port: 3000 })
// 访问 /metrics 获取 Prometheus 指标
```

### 手动创建 Span

```ts
import { runInSpan, generateTraceId } from '@hon/trading-agents/telemetry'

const result = runInSpan('process-data', (span) => {
  span.setAttribute('data.size', items.length)
  return transform(items)
})
```

## API 概览

### 初始化与生命周期

| 函数 | 说明 |
|------|------|
| `initialize(opts)` | 初始化 OTel SDK（全局 TracerProvider、OTLP 导出、采样率、系统指标）。多次调用幂等。 |
| `isInitialized()` | 查询是否已初始化 |

### 追踪

| 函数 | 说明 |
|------|------|
| `runInSpan(name, fn)` | 同步 Span 执行器 |
| `runInSpanAsync(name, fn)` | 异步 Span 执行器 |
| `enterSpan(name)` | 手动进入 Span（配合 `getCurrentSpan()` 使用） |
| `getTraceId()` | 获取当前活跃 Trace ID |
| `getCurrentSpan()` | 获取当前活跃 Span |

### Trace ID 工具

| 函数 | 说明 |
|------|------|
| `generateTraceId()` | 生成 32 位 hex Trace ID |
| `generateSpanId()` | 生成 16 位 hex Span ID |
| `parseTraceParent(header)` | 解析 W3C `traceparent` 头 |
| `formatTraceParent(traceId, spanId)` | 格式化 W3C `traceparent` 头 |

### 指标

| 函数 | 说明 |
|------|------|
| `createRequestTracker()` | 创建请求计数跟踪器 |
| `enableSystemMetrics()` | 启用系统指标（内存/CPU） |
| `registerMetricsRoute(app)` | 为 Fastify 实例注册 `/metrics` 端点 |
| `getMetrics()` | 获取 Prometheus 指标文本 |
| `getMetricsContentType()` | 获取 Prometheus 指标 Content-Type |

### Fastify 集成

| 函数 | 说明 |
|------|------|
| `setupTelemetry(app)` | 注册遥测钩子（自动 Span、请求 ID、trace 上下文传播） |
| `fastifyTelemetryPlugin` | Fastify 插件形式的遥测集成（`app.register(fastifyTelemetryPlugin)`） |

### gRPC 集成

| 函数 | 说明 |
|------|------|
| `createGrpcClientInterceptor()` | 创建 gRPC 客户端拦截器（自动注入 trace context） |
| `createGrpcServerInterceptor()` | 创建 gRPC 服务端拦截器（自动提取 trace context） |

### 类型

| 类型 | 说明 |
|------|------|
| `TelemetryOptions` | `initialize()` 配置选项 |
| `TraceContext` | W3C Trace Context（traceId, spanId, traceFlags） |
| `RequestLabels` | Prometheus 请求标签 |

## 关联文档

- [可观测性基础设施规范](../../../openspec/specs/shared--telemetry/spec.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
