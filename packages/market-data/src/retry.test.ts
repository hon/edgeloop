import { Observable } from 'rxjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { withRetryFn } from './retry'
import type { DataSourcePlugin } from './plugin'
import type { RetryOptions } from './retry'

describe('withRetryFn', () => {
  it('returns result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetryFn(fn)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('retries on retryable error and succeeds', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('HTTP 500 Server Error'))
      .mockRejectedValueOnce(new Error('HTTP 502 Bad Gateway'))
      .mockResolvedValue('recovered')
    const result = await withRetryFn(fn, { maxRetries: 3 })
    expect(result).toBe('recovered')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('throws after exhausting retries', async () => {
    const err = new Error('HTTP 503 Service Unavailable')
    const fn = vi.fn().mockRejectedValue(err)
    await expect(withRetryFn(fn, { maxRetries: 2 })).rejects.toThrow('HTTP 503')
    expect(fn).toHaveBeenCalledTimes(3) // initial + 2 retries
  })

  it('does not retry on non-retryable error (4xx)', async () => {
    const err = new Error('HTTP 400 Bad Request')
    const fn = vi.fn().mockRejectedValue(err)
    await expect(withRetryFn(fn)).rejects.toThrow('HTTP 400')
    expect(fn).toHaveBeenCalledTimes(1) // no retry
  })

  it('uses exponential backoff delay', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('HTTP 500'))
      .mockRejectedValueOnce(new Error('HTTP 500'))
      .mockResolvedValue('done')
    const start = Date.now()
    await withRetryFn(fn, { maxRetries: 2, baseDelay: 100 })
    const elapsed = Date.now() - start
    // attempt 0 fail → wait 100ms, attempt 1 fail → wait 200ms, attempt 2 succeed
    expect(elapsed).toBeGreaterThanOrEqual(280)
    expect(fn).toHaveBeenCalledTimes(3)
  }, 10000)

  it('respects custom isRetryable', async () => {
    const customIsRetryable = (e: Error) => e.message.includes('CUSTOM')
    const err1 = new Error('CUSTOM_ERROR')
    const err2 = new Error('OTHER_ERROR')
    const fn = vi.fn()
      .mockRejectedValueOnce(err1)
      .mockRejectedValueOnce(err2)
    // first fail: CUSTOM → retryable, second fail: OTHER → not retryable, throws
    await expect(
      withRetryFn(fn, { maxRetries: 3, isRetryable: customIsRetryable }),
    ).rejects.toThrow('OTHER_ERROR')
    expect(fn).toHaveBeenCalledTimes(2) // initial + 1 retry
  })
})
