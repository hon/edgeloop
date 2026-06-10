import { describe, it, expect } from 'vitest'
import {
  generateTraceId,
  generateSpanId,
  parseTraceParent,
  formatTraceParent,
} from '../src/trace-id'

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

  it('每次生成的值不同', () => {
    const a = generateSpanId()
    const b = generateSpanId()
    expect(a).not.toBe(b)
  })
})

describe('parseTraceParent', () => {
  it('应正确解析合法 traceparent', () => {
    const result = parseTraceParent(
      '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    )
    expect(result).toEqual({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
      traceFlags: '01',
    })
  })

  it('不完整格式返回 null', () => {
    expect(parseTraceParent('00-xx-xx')).toBeNull()
  })

  it('空字符串返回 null', () => {
    expect(parseTraceParent('')).toBeNull()
  })

  it('非 version=00 返回 null', () => {
    expect(parseTraceParent('01-xxx-xxx-xx')).toBeNull()
  })
})

describe('formatTraceParent', () => {
  it('应生成 W3C 格式字符串', () => {
    const str = formatTraceParent({
      traceId: '0af7651916cd43dd8448eb211c80319c',
      spanId: 'b7ad6b7169203331',
      traceFlags: '01',
    })
    expect(str).toBe(
      '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
    )
  })
})
