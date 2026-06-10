import { describe, it, expect } from 'vitest'
import {
  createGrpcClientInterceptor,
  createGrpcServerInterceptor,
} from '../src/grpc-interceptor'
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
