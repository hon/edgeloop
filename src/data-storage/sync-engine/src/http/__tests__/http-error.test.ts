import { describe, it, expect } from 'vitest'
import { HttpError } from '../http-error'

describe('HttpError', () => {
  it('应携带 HTTP 状态码和响应头', () => {
    const err = new HttpError('Too Many Requests', 429, { 'retry-after': '5' })
    expect(err.status).toBe(429)
    expect(err.headers['retry-after']).toBe('5')
    expect(err.name).toBe('HttpError')
    expect(err.message).toBe('Too Many Requests')
  })

  it('body 可选且默认为 undefined', () => {
    const err = new HttpError('Not Found', 404, {})
    expect(err.body).toBeUndefined()
  })

  it('应支持 body 参数', () => {
    const err = new HttpError('Internal Error', 502, {}, '{"error":"boom"}')
    expect(err.body).toBe('{"error":"boom"}')
  })

  it('headers key 应为原始传入值', () => {
    const err = new HttpError('Error', 500, {
      'content-type': 'application/json',
      'x-request-id': 'abc123',
    })
    expect(err.headers['content-type']).toBe('application/json')
    expect(err.headers['x-request-id']).toBe('abc123')
  })

  it('name 固定为 HttpError', () => {
    const err = new HttpError('Generic', 418, {})
    expect(err.name).toBe('HttpError')
  })
})
