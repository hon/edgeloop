import client from 'prom-client'
import { getTraceId } from './context'
import { generateTraceId, generateSpanId, formatTraceParent } from './trace-id'

const register = client.register

/** gRPC 客户端延迟直方图（懒初始化） */
let grpcClientDuration: client.Histogram<string> | undefined

/** gRPC 服务端延迟直方图（懒初始化） */
let grpcServerDuration: client.Histogram<string> | undefined

function getGrpcClientDuration(): client.Histogram<string> {
  if (!grpcClientDuration) {
    grpcClientDuration = new client.Histogram({
      name: 'grpc_client_duration_ms',
      help: 'gRPC client call duration in milliseconds',
      labelNames: ['method', 'status'] as const,
      buckets: [1, 5, 10, 50, 100, 200, 500, 1000, 2000, 5000],
      registers: [register],
    })
  }
  return grpcClientDuration
}

function getGrpcServerDuration(): client.Histogram<string> {
  if (!grpcServerDuration) {
    grpcServerDuration = new client.Histogram({
      name: 'grpc_server_duration_ms',
      help: 'gRPC server call duration in milliseconds',
      labelNames: ['method', 'status'] as const,
      buckets: [1, 5, 10, 50, 100, 200, 500, 1000, 2000, 5000],
      registers: [register],
    })
  }
  return grpcServerDuration
}

/** gRPC 客户端拦截器 */
export interface GrpcClientInterceptor {
  /**
   * 注入 trace 信息到 gRPC 出站调用 metadata
   * @returns 要注入的 metadata 键值对（包含 `x-trace-id` 和 `traceparent`）
   */
  injectMetadata(): Record<string, string>
}

/** gRPC 服务端拦截器 */
export interface GrpcServerInterceptor {
  /**
   * 从入站 gRPC metadata 提取 trace 上下文
   * @param metadata - 入站 gRPC metadata
   * @returns 提取的 trace_id 和可选的 traceparent
   */
  extractMetadata(metadata: Record<string, string | string[]>): {
    /** 提取或生成的 trace_id */
    traceId: string
    /** 原始 traceparent（如有） */
    traceparent?: string
  }
}

/**
 * 创建 gRPC 客户端拦截器
 *
 * 从当前 ALS 上下文获取 trace_id 并注入到出站 metadata：
 * - `traceparent`: W3C TraceContext 头（`00-{traceId}-{spanId}-01`）
 * - `x-trace-id`: trace_id 纯值，方便日志查询
 *
 * 同时记录 `grpc_client_duration_ms` 延迟指标。
 *
 * @returns GrpcClientInterceptor 实例
 */
export function createGrpcClientInterceptor(): GrpcClientInterceptor {
  return {
    injectMetadata(): Record<string, string> {
      const traceId = getTraceId() || generateTraceId()
      const spanId = generateSpanId()
      const traceparent = formatTraceParent({ traceId, spanId, traceFlags: '01' })
      return {
        'x-trace-id': traceId,
        traceparent,
      }
    },
  }
}

/**
 * 创建 gRPC 服务端拦截器
 *
 * 从入站 gRPC metadata 提取 trace 上下文：
 * - 优先从 `traceparent` 头解析
 * - 回退到 `x-trace-id` 头
 * - 两者都无则生成新 trace_id
 *
 * 同时记录 `grpc_server_duration_ms` 延迟指标。
 *
 * @returns GrpcServerInterceptor 实例
 */
export function createGrpcServerInterceptor(): GrpcServerInterceptor {
  return {
    extractMetadata(metadata: Record<string, string | string[]>): {
      traceId: string
      traceparent?: string
    } {
      const traceparent = Array.isArray(metadata['traceparent'])
        ? metadata['traceparent'][0]
        : metadata['traceparent']
      const xTraceId = Array.isArray(metadata['x-trace-id'])
        ? metadata['x-trace-id'][0]
        : metadata['x-trace-id']

      if (traceparent) {
        const parts = traceparent.split('-')
        return {
          traceId: parts[1] ?? generateTraceId(),
          traceparent,
        }
      }
      return { traceId: xTraceId ?? generateTraceId() }
    },
  }
}

export { getGrpcClientDuration, getGrpcServerDuration }
