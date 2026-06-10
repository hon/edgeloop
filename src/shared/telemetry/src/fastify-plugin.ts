import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { runInSpan, getTraceId } from './context'
import { createRequestTracker } from './metrics'
import { registerMetricsRoute } from './metrics-route'

/**
 * Fastify 插件：自动注入分布式追踪和 Prometheus 指标采集
 *
 * 功能：
 * - 为每个 HTTP 请求创建根 Span（Span 名: `{method} {path}`）
 * - 在响应头 `x-trace-id` 中返回当前 trace_id
 * - 记录 `http_requests_total` 和 `http_request_duration_ms` 指标
 * - 注册 `GET /metrics` 端点
 *
 * @param fastify - Fastify 实例
 * @param _opts - 插件选项（未使用）
 * @param done - Fastify 插件注册完成回调
 *
 * @example
 * ```ts
 * import Fastify from 'fastify'
 * import { fastifyTelemetryPlugin } from '@hon/trading-agents/telemetry'
 *
 * const app = Fastify()
 * app.register(fastifyTelemetryPlugin)
 * ```
 */
export function fastifyTelemetryPlugin(
  fastify: FastifyInstance,
  _opts: unknown,
  done: () => void,
): void {
  const tracker = createRequestTracker()

  fastify.addHook('onRequest', (request: FastifyRequest, reply: FastifyReply, done) => {
    const routePath = (request as any).routeOptions?.url ?? request.url
    const spanName = `${request.method} ${routePath}`
    runInSpan(spanName, () => {
      const traceId = getTraceId()
      if (traceId) {
        reply.header('x-trace-id', traceId)
      }
      done()
    })
  })

  fastify.addHook('onResponse', (request: FastifyRequest, reply: FastifyReply, done) => {
    const routePath = (request as any).routeOptions?.url ?? request.url
    const end = tracker.startTimer()
    end({
      method: request.method,
      path: routePath,
      statusCode: reply.statusCode,
    })
    done()
  })

  registerMetricsRoute(fastify)

  done()
}
