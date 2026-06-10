import { AsyncLocalStorage } from 'node:async_hooks'
import { trace } from '@opentelemetry/api'
import type { Span } from '@opentelemetry/api'

interface SpanContext {
  traceId: string
  spanId: string
  span: Span
}

const als = new AsyncLocalStorage<SpanContext>()

/**
 * 在当前 AsyncLocalStorage 上下文中运行函数，自动创建并管理 OpenTelemetry Span
 *
 * - 自动生成根 Span 或从调用栈中继承父 Span
 * - 函数抛出异常时 Span 状态标记为 ERROR 并记录异常
 * - 函数完成后 Span 自动结束
 *
 * @param name - Span 名称（如 `GET /api/scan`）
 * @param fn - 在 Span 上下文中执行的函数
 * @returns 函数返回值
 * @example
 * ```ts
 * const result = runInSpan('process-order', () => {
 *   const traceId = getTraceId()
 *   // 业务逻辑...
 *   return result
 * })
 * ```
 */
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
        span.setStatus({ code: 2 /* SpanStatusCode.ERROR */ })
        throw err
      } finally {
        span.end()
      }
    })
  })
}

/**
 * 获取当前异步上下文中的 trace_id
 * @returns 当前 Span 的 trace_id；若无上下文则返回空字符串
 */
export function getTraceId(): string {
  return als.getStore()?.traceId ?? ''
}

/**
 * 获取当前异步上下文中的 OpenTelemetry Span
 * @returns 当前 Span 对象；若无上下文则返回 undefined
 */
export function getCurrentSpan(): Span | undefined {
  return als.getStore()?.span
}
