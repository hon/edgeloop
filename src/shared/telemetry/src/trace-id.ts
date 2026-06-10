import type { TraceContext } from './types'

/**
 * 生成 W3C TraceContext 兼容的 32 字符 trace_id（16 字节随机值）
 * @returns 小写十六进制字符串
 */
export function generateTraceId(): string {
  const buf = new Uint8Array(16)
  crypto.getRandomValues(buf)
  return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * 生成 16 字符 span_id（8 字节随机值）
 * @returns 小写十六进制字符串
 */
export function generateSpanId(): string {
  const buf = new Uint8Array(8)
  crypto.getRandomValues(buf)
  return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * 从 W3C traceparent 头部解析出 TraceContext
 * @param traceparent - W3C traceparent 字符串，格式: `{version}-{trace_id}-{span_id}-{trace_flags}`
 * @returns 解析后的 TraceContext，解析失败返回 null
 * @example
 * ```ts
 * parseTraceParent('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01')
 * // { traceId: '0af765...', spanId: 'b7ad6b...', traceFlags: '01' }
 * ```
 */
export function parseTraceParent(traceparent: string): TraceContext | null {
  const parts = traceparent.split('-')
  if (parts.length !== 4) return null
  if (parts[0] !== '00') return null
  if (!/^[0-9a-f]{32}$/i.test(parts[1])) return null
  if (!/^[0-9a-f]{16}$/i.test(parts[2])) return null
  if (!/^[0-9a-f]{2}$/i.test(parts[3])) return null
  return {
    traceId: parts[1],
    spanId: parts[2],
    traceFlags: parts[3],
  }
}

/**
 * 从 TraceContext 生成 W3C traceparent 字符串
 * @param ctx - TraceContext 对象
 * @returns 格式为 `00-{trace_id}-{span_id}-{trace_flags}` 的字符串
 */
export function formatTraceParent(ctx: TraceContext): string {
  return `00-${ctx.traceId}-${ctx.spanId}-${ctx.traceFlags}`
}
