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
 * **注意**：此函数仅支持同步 `fn`。对于异步函数，请使用 `runInSpanAsync`。
 *
 * @param name - Span 名称（如 `GET /api/scan`）
 * @param fn - 在 Span 上下文中执行的函数
 * @returns 函数返回值
 * @throws 如果 `fn` 抛出异常，Span 记录异常后重新抛出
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
 * 在当前执行上下文中设置 Span 作为 ALS 上下文
 *
 * 与 `runInSpan` 不同，此函数不管理 Span 的生命周期——调用者需要自行结束 Span。
 * 适用于需要在异步回调链中保持 Span 上下文的场景（如 Fastify onRequest/onResponse 钩子）。
 *
 * @param span - OpenTelemetry Span 对象
 * @example
 * ```ts
 * const span = tracer.startSpan('my-operation')
 * enterSpan(span)
 * // ... 异步操作在上下文中运行 ...
 * span.end()
 * ```
 */
export function enterSpan(span: Span): void {
  const ctx: SpanContext = {
    traceId: span.spanContext().traceId,
    spanId: span.spanContext().spanId,
    span,
  }
  als.enterWith(ctx)
}

/**
 * 在 AsyncLocalStorage 上下文中运行**异步**函数，自动创建并管理 OpenTelemetry Span
 *
 * 与 `runInSpan` 不同，此函数正确处理异步函数返回的 Promise，在 Promise 完成后才结束 Span。
 *
 * @param name - Span 名称
 * @param fn - 返回 Promise 的异步函数
 * @returns 函数返回的 Promise（保持类型一致）
 * @throws 如果 `fn` 返回的 Promise reject，Span 记录异常后重新 reject
 * @example
 * ```ts
 * const result = await runInSpanAsync('fetch-data', async () => {
 *   const traceId = getTraceId()
 *   return await db.query('...')
 * })
 * ```
 */
export async function runInSpanAsync<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const tracer = trace.getTracer('trading-agents')
  const span = tracer.startSpan(name)
  const traceId = span.spanContext().traceId
  const spanId = span.spanContext().spanId
  const ctx: SpanContext = { traceId, spanId, span }
  try {
    return await als.run(ctx, fn)
  } catch (err) {
    span.recordException(err as Error)
    span.setStatus({ code: 2 /* SpanStatusCode.ERROR */ })
    throw err
  } finally {
    span.end()
  }
}

/**
 * 获取当前异步上下文中的 OpenTelemetry Span
 * @returns 当前 Span 对象；若无上下文则返回 undefined
 */
export function getCurrentSpan(): Span | undefined {
  return als.getStore()?.span
}
