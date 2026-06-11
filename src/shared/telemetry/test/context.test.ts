import { describe, it, expect } from 'vitest'
import { runInSpan, runInSpanAsync, getTraceId, getCurrentSpan } from '../src/context'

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

  it('函数抛出异常时向上传播', () => {
    expect(() => {
      runInSpan('failing', () => {
        throw new Error('boom')
      })
    }).toThrow('boom')
  })

  it('Span 内 getCurrentSpan 返回对象', () => {
    runInSpan('test', () => {
      const span = getCurrentSpan()
      expect(span).toBeDefined()
      expect(span!.spanContext().traceId).toMatch(/^[0-9a-f]{32}$/)
    })
  })

  it('Span 外 getCurrentSpan 返回 undefined', () => {
    expect(getCurrentSpan()).toBeUndefined()
  })
})

describe('runInSpanAsync', () => {
  it('异步 Span 内可获取 trace_id', async () => {
    const traceId = await runInSpanAsync('async-test', async () => {
      return getTraceId()
    })
    expect(traceId).toMatch(/^[0-9a-f]{32}$/)
  })

  it('异步函数抛出异常时向上传播', async () => {
    await expect(
      runInSpanAsync('failing-async', async () => {
        throw new Error('async boom')
      }),
    ).rejects.toThrow('async boom')
  })

  it('异步 Span 内 getCurrentSpan 返回对象', async () => {
    await runInSpanAsync('async-test', async () => {
      const span = getCurrentSpan()
      expect(span).toBeDefined()
      expect(span!.spanContext().traceId).toMatch(/^[0-9a-f]{32}$/)
    })
  })
})
