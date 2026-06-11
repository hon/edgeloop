import { describe, it, expect, beforeEach } from 'vitest'
import client from 'prom-client'
import {
  createGrpcClientInterceptor,
  createGrpcServerInterceptor,
} from '../src/grpc-interceptor'
import { getGrpcClientDuration, getGrpcServerDuration } from '../src/grpc-interceptor'
import { runInSpan, getTraceId } from '../src/context'
import { parseTraceParent } from '../src/trace-id'
import { getMetrics } from '../src/metrics'

beforeEach(() => {
  client.register.clear()
})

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

  it('注入 traceparent 头（W3C 格式）', () => {
    runInSpan('grpc-call', () => {
      const interceptor = createGrpcClientInterceptor()
      const meta = interceptor.injectMetadata()
      expect(meta['traceparent']).toMatch(
        /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/,
      )
      const parsed = parseTraceParent(meta['traceparent'])
      expect(parsed).toBeDefined()
      expect(parsed!.traceId).toBe(getTraceId())
    })
  })

  it('不在上下文内时生成新 trace_id（含 traceparent）', () => {
    const interceptor = createGrpcClientInterceptor()
    const meta = interceptor.injectMetadata()
    expect(meta['x-trace-id']).toMatch(/^[0-9a-f]{32}$/)
    expect(meta['traceparent']).toMatch(
      /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/,
    )
  })
})

describe('createGrpcServerInterceptor', () => {
  it('从 traceparent 提取 trace_id', () => {
    const interceptor = createGrpcServerInterceptor()
    const result = interceptor.extractMetadata({
      traceparent:
        '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    })
    expect(result.traceId).toBe('0af7651916cd43dd8448eb211c80319c')
    expect(result.traceparent).toBe(
      '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    )
  })

  it('从 x-trace-id 提取 trace_id', () => {
    const interceptor = createGrpcServerInterceptor()
    const result = interceptor.extractMetadata({
      'x-trace-id': 'abcdef1234567890abcdef1234567890',
    })
    expect(result.traceId).toBe('abcdef1234567890abcdef1234567890')
  })

  it('无 metadata 时生成新 trace_id', () => {
    const interceptor = createGrpcServerInterceptor()
    const result = interceptor.extractMetadata({})
    expect(result.traceId).toMatch(/^[0-9a-f]{32}$/)
  })
})

describe('gRPC 延迟指标', () => {
  it('grpc_client_duration_ms 已注册', async () => {
    const hist = getGrpcClientDuration()
    expect(hist.name).toBe('grpc_client_duration_ms')
    const m = await getMetrics()
    expect(m).toContain('grpc_client_duration_ms')
  })

  it('grpc_server_duration_ms 已注册', async () => {
    const hist = getGrpcServerDuration()
    expect(hist.name).toBe('grpc_server_duration_ms')
    const m = await getMetrics()
    expect(m).toContain('grpc_server_duration_ms')
  })
})
