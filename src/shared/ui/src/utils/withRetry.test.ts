import { describe, it, expect, vi } from 'vitest'
import { withRetry, isRetryable, sleep } from './withRetry'

describe('sleep', () => {
  it('should resolve after specified ms', async () => {
    const start = Date.now()
    await sleep(50)
    expect(Date.now() - start).toBeGreaterThanOrEqual(45)
  })
})

describe('isRetryable', () => {
  it('should return true for TypeError', () => {
    expect(isRetryable(new TypeError('network error'))).toBe(true)
  })

  it('should return true for 5xx errors', () => {
    const err = new Error('server error')
    ;(err as any).status = 502
    expect(isRetryable(err)).toBe(true)
  })

  it('should return false for 4xx errors', () => {
    const err = new Error('not found')
    ;(err as any).status = 404
    expect(isRetryable(err)).toBe(false)
  })

  it('should return false for regular Error', () => {
    expect(isRetryable(new Error('generic'))).toBe(false)
  })
})

describe('withRetry', () => {
  it('should return result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetry(fn)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('should retry on retryable error then succeed', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new TypeError('network'), { status: 0 }))
      .mockResolvedValueOnce('recovered')
    const result = await withRetry(fn, { maxRetries: 1, baseDelay: 10 })
    expect(result).toBe('recovered')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('should throw after exhausting retries', async () => {
    const fn = vi.fn().mockRejectedValue(new TypeError('persistent'))
    await expect(withRetry(fn, { maxRetries: 2, baseDelay: 10 })).rejects.toThrow('persistent')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('should not retry non-retryable errors', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('bad request'))
    await expect(withRetry(fn)).rejects.toThrow('bad request')
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
