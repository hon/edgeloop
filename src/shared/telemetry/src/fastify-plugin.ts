import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import type { Span } from '@opentelemetry/api'
import { trace } from '@opentelemetry/api'
import { enterSpan } from './context'
import { createRequestTracker } from './metrics'
import { registerMetricsRoute } from './metrics-route'

/** 用于在 `reply` 上存储 Span 引用的 Symbol */
const SPAN_KEY = Symbol('telemetry-span')

/**
 * 在 Fastify 实例上注册遥测钩子和 `/metrics` 端点
 *
 * 功能：
 * - 为每个 HTTP 请求创建根 Span（Span 名: `{method} {path}`）
 * - 在响应头 `x-trace-id` 中返回当前 trace_id
 * - 记录 `http_requests_total` 和 `http_request_duration_ms` 指标
 * - 注册 `GET /metrics` 端点
 * - 处理异常时标记 Span 状态为 ERROR 并记录异常
 *
 * Span 生命周期：`onRequest` 启动 → 贯穿整个请求处理链路（含异步 handler）→ `onResponse` 结束。
 *
 * **钩子传播规则**：Fastify 钩子从注册层级向下传递到子封装上下文。建议在根层级调用此函数，
 * 确保所有路由（含子插件中的）均受遥测覆盖。
 *
 * @param fastify - Fastify 实例
 *
 * @example
 * ```ts
 * import Fastify from 'fastify'
 * import { setupTelemetry } from '@hon/trading-agents/telemetry'
 *
 * const app = Fastify()
 * setupTelemetry(app)
 *
 * // 子插件中的路由也会自动受遥测覆盖
 * app.register(async (fastify) => {
 *   fastify.get('/api/scan', handler)
 * })
 * ```
 */
export function setupTelemetry(fastify: FastifyInstance): void {
  const tracker = createRequestTracker()
  const tracer = trace.getTracer('trading-agents')

  fastify.addHook('onRequest', (request: FastifyRequest, reply: FastifyReply, done) => {
    const routePath = (request as any).routeOptions?.url ?? request.url
    const spanName = `${request.method} ${routePath}`
    const span = tracer.startSpan(spanName)
    const traceId = span.spanContext().traceId

    // 设置 ALS 上下文（上下文在异步回调链中持续有效，包括 async handler）
    enterSpan(span)

    // 存储 Span 引用，供 onResponse/onError 结束 Span
    ;(reply as any)[SPAN_KEY] = span

    // 注入 trace_id 到响应头
    reply.header('x-trace-id', traceId)

    done()
  })

  fastify.addHook('onResponse', (request: FastifyRequest, reply: FastifyReply, done) => {
    const span = (reply as any)[SPAN_KEY] as Span | undefined
    if (span) {
      span.setAttribute('http.status_code', reply.statusCode)
      if (reply.statusCode >= 400) {
        span.setStatus({ code: 2 /* SpanStatusCode.ERROR */ })
      }
      span.end()
    }

    const routePath = (request as any).routeOptions?.url ?? request.url
    const end = tracker.startTimer()
    end({
      method: request.method,
      path: routePath,
      statusCode: reply.statusCode,
    })
    done()
  })

  fastify.addHook('onError', (_request, reply: FastifyReply, error, done) => {
    const span = (reply as any)[SPAN_KEY] as Span | undefined
    if (span) {
      span.recordException(error)
    }
    done()
  })

  registerMetricsRoute(fastify)
}

/**
 * Fastify 插件形式（兼容旧版 API）
 *
 * **注意**：由于 Fastify 封装限制，插件内的钩子仅作用于同一封装上下文中的路由。
 * 推荐使用 `setupTelemetry(fastify)` 替代。
 *
 * @deprecated 请使用 `setupTelemetry(fastify)` 代替，以获得更可预测的钩子传播行为
 */
export function fastifyTelemetryPlugin(
  fastify: FastifyInstance,
  _opts: unknown,
  done: () => void,
): void {
  setupTelemetry(fastify)
  done()
}
