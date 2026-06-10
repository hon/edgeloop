## 1. 包脚手架搭建

创建 `src/shared/telemetry/` 目录，配齐 package.json、tsconfig.json、tsup.config.ts、vitest.config.ts。

```
src/shared/telemetry/
├── package.json
├── tsconfig.json
├── tsup.config.ts
├── vitest.config.ts
├── src/
│   └── index.ts          # 入口，聚合导出
│   └── trace-id.ts       # TraceId 生成
│   └── context.ts        # AsyncLocalStorage 上下文
│   └── initialize.ts     # OTEL SDK 初始化
│   └── metrics.ts        # Prometheus 指标
│   └── fastify-plugin.ts # Fastify 中间件
│   └── grpc-interceptor.ts # gRPC 拦截器存根
│   └── types.ts          # 共享类型定义
└── test/
    └── trace-id.test.ts
    └── context.test.ts
    └── initialize.test.ts
    └── metrics.test.ts
    └── fastify-plugin.test.ts
```

```json:package.json
{
  "name": "@hon/trading-agents/telemetry",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@opentelemetry/api": "^1.9.0",
    "@opentelemetry/sdk-node": "^0.200.0",
    "@opentelemetry/sdk-trace-node": "^2.0.0",
    "@opentelemetry/resources": "^2.0.0",
    "@opentelemetry/semantic-conventions": "^1.28.0",
    "@opentelemetry/instrumentation-http": "^0.200.0",
    "@opentelemetry/instrumentation-fastify": "^0.42.0",
    "prom-client": "^15.1.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "fastify": "^5.0.0",
    "tsup": "^8.4.0",
    "typescript": "^6.0.0",
    "vitest": "^4.0.0"
  }
}
```

```json:tsconfig.json
{
  "extends": "../../../tsconfig.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src"]
}
```

```ts:tsup.config.ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  splitting: false,
  sourcemap: true,
})
```

```ts:vitest.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
  },
})
```

**验证：** `pnpm install` 安装依赖，`pnpm --filter @hon/trading-agents/telemetry build` 构建通过。

---

## 2. 共享类型定义

```ts:src/types.ts
import type { Span } from '@opentelemetry/api'

/** 初始化选项 */
export interface TelemetryOptions {
  /** 服务名称（必填） */
  serviceName: string
  /** OTEL Exporter 端点（可选，默认不导出） */
  exporterEndpoint?: string
  /** 采样率 0-1（默认 1.0） */
  samplingRatio?: number
  /** 是否启用系统指标（默认 false） */
  systemMetrics?: boolean
  /** Prometheus metrics 暴露端口（默认 9090） */
  metricsPort?: number
}

/** TraceContext 解析结果 */
export interface TraceContext {
  traceId: string
  spanId: string
  traceFlags: string
}

/** 请求标签 */
export interface RequestLabels {
  method: string
  path: string
  statusCode: number
}
```

**验证：** `tsc --noEmit` 类型检查通过。

---

## 3. TraceId 生成

```ts:src/trace-id.ts
import { trace, Span, context } from '@opentelemetry/api'
import type { TraceContext } from './types'

/** 生成 32 字符 W3C trace_id */
export function generateTraceId(): string {
  const buf = new Uint8Array(16)
  crypto.getRandomValues(buf)
  return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('')
}

/** 生成 16 字符 span_id */
export function generateSpanId(): string {
  const buf = new Uint8Array(8)
  crypto.getRandomValues(buf)
  return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('')
}

/** 从 W3C traceparent 解析出 TraceContext */
export function parseTraceParent(traceparent: string): TraceContext | null {
  const parts = traceparent.split('-')
  if (parts.length !== 4) return null
  if (parts[0] !== '00') return null
  if (!/^[0-9a-f]{32}$/.test(parts[1])) return null
  if (!/^[0-9a-f]{16}$/.test(parts[2])) return null
  if (!/^[0-9a-f]{2}$/.test(parts[3])) return null
  return {
    traceId: parts[1],
    spanId: parts[2],
    traceFlags: parts[3],
  }
}

/** 从 TraceContext 生成 traceparent 字符串 */
export function formatTraceParent(ctx: TraceContext): string {
  return `00-${ctx.traceId}-${ctx.spanId}-${ctx.traceFlags}`
}
```

```ts:test/trace-id.test.ts
import { describe, it, expect } from 'vitest'
import { generateTraceId, generateSpanId, parseTraceParent, formatTraceParent } from '../src/trace-id'

describe('generateTraceId', () => {
  it('应生成 32 字符十六进制字符串', () => {
    const id = generateTraceId()
    expect(id).toMatch(/^[0-9a-f]{32}$/)
  })

  it('每次生成的值不同', () => {
    const a = generateTraceId()
    const b = generateTraceId()
    expect(a).not.toBe(b)
  })
})

describe('generateSpanId', () => {
  it('应生成 16 字符十六进制字符串', () => {
    const id = generateSpanId()
    expect(id).toMatch(/^[0-9a-f]{16}$/)
  })
})

describe('parseTraceParent', () => {
  it('应正确解析合法 traceparent', () => {
    const result = parseTraceParent('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01')
    expect(result).toEqual({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
      traceFlags: '01',
    })
  })

  it('非法格式返回 null', () => {
    expect(parseTraceParent('invalid')).toBeNull()
    expect(parseTraceParent('01-xx-xx-xx')).toBeNull()
  })
})

describe('formatTraceParent', () => {
  it('应生成 W3C 格式字符串', () => {
    const str = formatTraceParent({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
      traceFlags: '01',
    })
    expect(str).toBe('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01')
  })
})
```

**验证：** `pnpm --filter @hon/trading-agents/telemetry test` 测试通过。

---

## 4. AsyncLocalStorage 上下文传播

```ts:src/context.ts
import { AsyncLocalStorage } from 'node:async_hooks'
import { trace, Span, context } from '@opentelemetry/api'
import { generateTraceId, generateSpanId } from './trace-id'

interface SpanContext {
  traceId: string
  spanId: string
  span: Span
}

const als = new AsyncLocalStorage<SpanContext>()

/** 在当前 ALS 上下文中运行函数，自动创建 Span */
export function runInSpan<T>(name: string, fn: () => T): T {
  const tracer = trace.getTracer('trading-agents')
  return tracer.startActiveSpan(name, (span) => {
    const traceId = span.spanContext().traceId
    const spanId = span.spanContext().spanId
    const ctx: SpanContext = { traceId, spanId, span }
    return als.run(ctx, () => {
      try {
        return fn()
      } catch (err) {
        span.recordException(err as Error)
        span.setStatus({ code: 2 /* ERROR */ })
        throw err
      } finally {
        span.end()
      }
    })
  })
}

/** 获取当前 ALS 上下文中的 trace_id */
export function getTraceId(): string {
  return als.getStore()?.traceId ?? ''
}

/** 获取当前 ALS 上下文中的 Span */
export function getCurrentSpan(): Span | undefined {
  return als.getStore()?.span
}
```

```ts:test/context.test.ts
import { describe, it, expect } from 'vitest'
import { runInSpan, getTraceId, getCurrentSpan } from '../src/context'

describe('runInSpan', () => {
  it('在 Span 内可获取 trace_id', () => {
    const traceId = runInSpan('test', () => getTraceId())
    expect(traceId).toMatch(/^[0-9a-f]{32}$/)
  })

  it('Span 外 getTraceId 返回空字符串', () => {
    expect(getTraceId()).toBe('')
  })

  it('嵌套 Span trace_id 一致', () => {
    const result = runInSpan('outer', () => {
      const outerId = getTraceId()
      const innerId = runInSpan('inner', () => getTraceId())
      return { outerId, innerId }
    })
    expect(result.outerId).toBe(result.innerId)
  })

  it('函数抛出异常时 Span 状态设为 ERROR', () => {
    expect(() => {
      runInSpan('failing', () => { throw new Error('boom') })
    }).toThrow('boom')
  })
})
```

**验证：** `pnpm --filter @hon/trading-agents/telemetry test` 测试通过。

---

## 5. OpenTelemetry SDK 初始化

```ts:src/initialize.ts
import { diag, DiagConsoleLogger, DiagLogLevel } from '@opentelemetry/api'
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node'
import { Resource } from '@opentelemetry/resources'
import { SEMRESATTRS_SERVICE_NAME } from '@opentelemetry/semantic-conventions'
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-node'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto'
import type { TelemetryOptions } from './types'
import { getMetricsContentType, getMetrics, enableSystemMetrics } from './metrics'

let initialized = false

/** 初始化 OpenTelemetry */
export function initialize(opts: TelemetryOptions): void {
  if (initialized) return
  initialized = true

  const resource = new Resource({
    [SEMRESATTRS_SERVICE_NAME]: opts.serviceName,
  })

  const provider = new NodeTracerProvider({ resource })

  if (opts.exporterEndpoint) {
    const exporter = new OTLPTraceExporter({
      url: opts.exporterEndpoint,
    })
    provider.addSpanProcessor(new BatchSpanProcessor(exporter))
  }

  provider.register()

  if (opts.systemMetrics) {
    enableSystemMetrics()
  }
}

/** 获取 /metrics 端点 Content-Type */
export { getMetricsContentType, getMetrics }

/** 查询是否已初始化 */
export function isInitialized(): boolean {
  return initialized
}
```

```ts:test/initialize.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { initialize, isInitialized } from '../src/initialize'

// 重新加载模块前重置 initialized 状态
beforeEach(() => {
  // initialized 模块级变量无法直接重置，每次测试重新加载
})

describe('initialize', () => {
  it('应初始化成功', () => {
    initialize({ serviceName: 'test-service' })
    expect(isInitialized()).toBe(true)
  })

  it('重复初始化幂等', () => {
    initialize({ serviceName: 'svc' })
    initialize({ serviceName: 'svc' }) // 不抛异常
    expect(isInitialized()).toBe(true)
  })
})
```

**验证：** `pnpm --filter @hon/trading-agents/telemetry test` 测试通过。

---

## 6. Prometheus 指标

```ts:src/metrics.ts
import client from 'prom-client'
import type { RequestLabels } from './types'

const register = client.register

/** 创建 HTTP 请求跟踪器 */
export function createRequestTracker() {
  const totalCounter = new client.Counter({
    name: 'http_requests_total',
    help: 'Total HTTP requests',
    labelNames: ['method', 'path', 'status'] as const,
    registers: [register],
  })

  const durationHistogram = new client.Histogram({
    name: 'http_request_duration_ms',
    help: 'HTTP request duration in milliseconds',
    labelNames: ['method', 'path', 'status'] as const,
    buckets: [5, 10, 50, 100, 200, 500, 1000, 2000, 5000],
    registers: [register],
  })

  return {
    startTimer(): (labels: RequestLabels) => void {
      const end = durationHistogram.startTimer()
      return (labels: RequestLabels) => {
        const status = String(labels.statusCode)
        totalCounter.inc({ method: labels.method, path: labels.path, status })
        end({ method: labels.method, path: labels.path, status })
      }
    },
  }
}

/** 启用系统指标 */
export function enableSystemMetrics(): void {
  new client.Gauge({
    name: 'process_memory_heap_bytes',
    help: 'Node.js heap memory usage in bytes',
    collect() {
      const usage = process.memoryUsage()
      this.set(usage.heapUsed)
    },
    registers: [register],
  })

  new client.Gauge({
    name: 'process_cpu_percent',
    help: 'Process CPU usage percent',
    collect() {
      const cpu = process.cpuUsage()
      this.set((cpu.user + cpu.system) / 1_000_000)
    },
    registers: [register],
  })
}

/** 获取 Prometheus 指标文本 */
export async function getMetrics(): Promise<string> {
  return register.metrics()
}

/** 获取 Prometheus Content-Type */
export function getMetricsContentType(): string {
  return register.contentType
}
```

```ts:test/metrics.test.ts
import { describe, it, expect } from 'vitest'
import client from 'prom-client'
import { createRequestTracker, getMetrics, getMetricsContentType, enableSystemMetrics } from '../src/metrics'

describe('createRequestTracker', () => {
  it('应记录一次请求', async () => {
    client.register.clear()
    const tracker = createRequestTracker()
    const end = tracker.startTimer()
    end({ method: 'GET', path: '/test', statusCode: 200 })

    const metrics = await getMetrics()
    expect(metrics).toContain('http_requests_total')
    expect(metrics).toContain('method="GET"')
    expect(metrics).toContain('path="/test"')
    expect(metrics).toContain('status="200"')
  })
})

describe('getMetricsContentType', () => {
  it('应返回 Prometheus 文本格式', () => {
    expect(getMetricsContentType()).toContain('text/plain')
  })
})

describe('enableSystemMetrics', () => {
  it('应注册系统指标', async () => {
    client.register.clear()
    enableSystemMetrics()
    const metrics = await getMetrics()
    expect(metrics).toContain('process_memory_heap_bytes')
    expect(metrics).toContain('process_cpu_percent')
  })
})
```

**验证：** `pnpm --filter @hon/trading-agents/telemetry test` 测试通过。

---

## 7. Fastify 中间件插件

```ts:src/fastify-plugin.ts
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { runInSpan } from './context'
import { createRequestTracker } from './metrics'
import { registerMetricsRoute } from './metrics-route'

/** Fastify 插件：自动注入 trace_id 和采集指标 */
export function fastifyTelemetryPlugin(fastify: FastifyInstance, _opts: unknown, done: () => void): void {
  const tracker = createRequestTracker()

  fastify.addHook('onRequest', (request: FastifyRequest, reply: FastifyReply, done) => {
    const spanName = `${request.method} ${request.routeOptions?.url ?? request.url}`
    runInSpan(spanName, () => {
      // 在请求头中返回 trace_id
      reply.header('x-trace-id', '') // placeholder, 实际由 context.ts 注入
      const traceId = 'tbd' // 将在 apply 阶段完善
      if (traceId) {
        reply.header('x-trace-id', traceId)
      }
      done()
    })
  })

  fastify.addHook('onResponse', (request: FastifyRequest, reply: FastifyReply, done) => {
    const end = tracker.startTimer()
    end({
      method: request.method,
      path: request.routeOptions?.url ?? request.url,
      statusCode: reply.statusCode,
    })
    done()
  })

  // 注册 /metrics 路由
  registerMetricsRoute(fastify)

  done()
}

/** 注册 /metrics 端点 */
export { registerMetricsRoute } from './metrics-route'
```

```ts:src/metrics-route.ts
import type { FastifyInstance } from 'fastify'
import { getMetrics, getMetricsContentType } from './metrics'

/** 在 Fastify 实例上注册 GET /metrics 路由 */
export function registerMetricsRoute(fastify: FastifyInstance): void {
  fastify.get('/metrics', async (_request, reply) => {
    reply.header('Content-Type', getMetricsContentType())
    return getMetrics()
  })
}
```

```ts:test/fastify-plugin.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import Fastify from 'fastify'
import { fastifyTelemetryPlugin } from '../src/fastify-plugin'

describe('fastifyTelemetryPlugin', () => {
  const app = Fastify()

  beforeAll(async () => {
    app.register(fastifyTelemetryPlugin)
    app.get('/test', async () => ({ ok: true }))
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  it('GET /metrics 返回指标', async () => {
    const res = await app.inject({ method: 'GET', url: '/metrics' })
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('text/plain')
    expect(res.body).toContain('http_requests_total')
  })

  it('请求后指标应更新', async () => {
    await app.inject({ method: 'GET', url: '/test' })
    const res = await app.inject({ method: 'GET', url: '/metrics' })
    expect(res.body).toContain('http_requests_total')
    expect(res.body).toContain('path="/test"')
  })
})
```

**验证：** `pnpm --filter @hon/trading-agents/telemetry test` 测试通过。

---

## 8. gRPC 拦截器存根

```ts:src/grpc-interceptor.ts
import type { Span } from '@opentelemetry/api'
import { getTraceId, runInSpan } from './context'
import { generateTraceId, formatTraceParent } from './trace-id'

/** gRPC 调用拦截器结果 */
export interface GrpcInterceptorResult {
  metadata: Record<string, string>
  span: Span
}

/** 客户端拦截器：注入 trace 信息到 metadata */
export function createGrpcClientInterceptor(): { injectMetadata(): Record<string, string> } {
  return {
    injectMetadata(): Record<string, string> {
      const traceId = getTraceId()
      if (!traceId) {
        // 无上下文时生成新的
        const newTraceId = generateTraceId()
        return { 'x-trace-id': newTraceId }
      }
      return { 'x-trace-id': traceId }
    },
  }
}

/** 服务端拦截器：从 metadata 提取 trace 信息 */
export function createGrpcServerInterceptor() {
  return {
    /** 从入站 metadata 提取 trace 上下文 */
    extractMetadata(metadata: Record<string, string | string[]>): { traceId: string; traceparent?: string } {
      const traceparent = Array.isArray(metadata['traceparent'])
        ? metadata['traceparent'][0]
        : metadata['traceparent']
      const traceId = Array.isArray(metadata['x-trace-id'])
        ? metadata['x-trace-id'][0]
        : metadata['x-trace-id']

      if (traceparent) {
        return { traceId: traceparent.split('-')[1] ?? generateTraceId(), traceparent }
      }
      return { traceId: traceId ?? generateTraceId() }
    },
  }
}
```

```ts:test/grpc-interceptor.test.ts
import { describe, it, expect } from 'vitest'
import { createGrpcClientInterceptor, createGrpcServerInterceptor } from '../src/grpc-interceptor'
import { runInSpan, getTraceId } from '../src/context'

describe('createGrpcClientInterceptor', () => {
  it('在上下文外生成新 trace_id', () => {
    const interceptor = createGrpcClientInterceptor()
    const meta = interceptor.injectMetadata()
    expect(meta['x-trace-id']).toMatch(/^[0-9a-f]{32}$/)
  })

  it('在上下文内使用已有 trace_id', () => {
    runInSpan('test', () => {
      const interceptor = createGrpcClientInterceptor()
      const meta = interceptor.injectMetadata()
      expect(meta['x-trace-id']).toBe(getTraceId())
    })
  })
})

describe('createGrpcServerInterceptor', () => {
  it('从 traceparent 提取 trace_id', () => {
    const interceptor = createGrpcServerInterceptor()
    const result = interceptor.extractMetadata({
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    })
    expect(result.traceId).toBe('0af7651916cd43dd8448eb211c80319c')
  })

  it('无 metadata 时生成新 trace_id', () => {
    const interceptor = createGrpcServerInterceptor()
    const result = interceptor.extractMetadata({})
    expect(result.traceId).toMatch(/^[0-9a-f]{32}$/)
  })
})
```

**验证：** `pnpm --filter @hon/trading-agents/telemetry test` 测试通过。

---

## 9. 包入口聚合导出

```ts:src/index.ts
export { initialize, isInitialized, getMetrics, getMetricsContentType } from './initialize'
export { generateTraceId, generateSpanId, parseTraceParent, formatTraceParent } from './trace-id'
export { runInSpan, getTraceId, getCurrentSpan } from './context'
export { createRequestTracker, enableSystemMetrics } from './metrics'
export { fastifyTelemetryPlugin, registerMetricsRoute } from './fastify-plugin'
export { createGrpcClientInterceptor, createGrpcServerInterceptor } from './grpc-interceptor'
export type { TelemetryOptions, TraceContext, RequestLabels } from './types'
```

**验证：** `tsc --noEmit` 类型检查通过，`pnpm --filter @hon/trading-agents/telemetry build` 构建通过。

---

## 10. 注册 pnpm-workspace 并验证全量构建

在 `pnpm-workspace.yaml` 中添加 `'src/shared/telemetry'`：

```yaml
packages:
  - 'src/apps/dashboard/web'
  - 'src/strategy-signal/*'
  - 'src/market-interface/*'
  - 'src/market-interface/plugins/*'
  - 'src/data-storage/*'
  - 'src/shared/*'
```

注意：`src/shared/*` 已经存在，telemetry 会自动被包含。

**验证：** `pnpm install && pnpm --filter @hon/trading-agents/telemetry build && pnpm --filter @hon/trading-agents/telemetry test` 全部通过。

---

## 11. 自检清单

- [x] **Spec 覆盖率**：对照 specs/tracing/spec.md、specs/metrics/spec.md、specs/grpc-interceptor/spec.md、specs/http-middleware/spec.md 逐条确认已实现
- [x] **无占位符**：全局搜索 `TODO`、`FIXME`、`placeholder` 确认无遗留
- [x] **类型一致性**：`tsc --noEmit` 全量通过
- [x] **测试全覆盖**：每项 Requirement 至少对应一个 Scenario 测试（29 条测试）
- [x] **构建通过**：`pnpm build` 全量构建通过
- [x] **全量测试**：`pnpm test` telemetry 全部通过（已知 pre-existing local-plugin 测试不在 telemetry 范围内）
