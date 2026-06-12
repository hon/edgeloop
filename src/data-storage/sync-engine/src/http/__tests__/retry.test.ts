import { describe, it, expect, vi } from 'vitest'
import { withRetry } from '../retry'
import { HttpError } from '../http-error'
import type { RetryConfig } from '../retry'

function makeHttpError(status: number, headers?: Record<string, string>) {
  return new HttpError(`HTTP ${status}`, status, headers ?? {})
}

const networkErr = new TypeError('fetch failed')

describe('withRetry', () => {
  const fastConfig: RetryConfig = { maxRetries: 3, baseDelayMs: 10, maxDelayMs: 100 }

  it('首次请求成功不重试', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetry(fn, fastConfig)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('429 错误后重试并成功', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(makeHttpError(429))
      .mockResolvedValueOnce('ok')
    const result = await withRetry(fn, fastConfig)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('5xx 错误后重试', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(makeHttpError(502))
      .mockRejectedValueOnce(makeHttpError(503))
      .mockResolvedValueOnce('ok')
    const result = await withRetry(fn, fastConfig)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('4xx 错误（非 429）不重试', async () => {
    const fn = vi.fn().mockRejectedValue(makeHttpError(404))
    await expect(withRetry(fn, fastConfig)).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('400 错误不重试', async () => {
    const fn = vi.fn().mockRejectedValue(makeHttpError(400))
    await expect(withRetry(fn, fastConfig)).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('401 错误不重试', async () => {
    const fn = vi.fn().mockRejectedValue(makeHttpError(401))
    await expect(withRetry(fn, fastConfig)).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('403 错误不重试', async () => {
    const fn = vi.fn().mockRejectedValue(makeHttpError(403))
    await expect(withRetry(fn, fastConfig)).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('网络层错误可重试', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(networkErr)
      .mockResolvedValueOnce('ok')
    const result = await withRetry(fn, fastConfig)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('重试耗尽后抛最后一次错误', async () => {
    const fn = vi.fn().mockRejectedValue(makeHttpError(429))
    await expect(withRetry(fn, { ...fastConfig, maxRetries: 2 })).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(3) // 1 initial + 2 retries
  })

  it('maxRetries=0 不重试', async () => {
    const fn = vi.fn().mockRejectedValue(makeHttpError(429))
    await expect(withRetry(fn, { maxRetries: 0, baseDelayMs: 10 })).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('429 优先读 Retry-After 头', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new HttpError('Rate limit', 429, { 'retry-after': '1' }))
      .mockResolvedValueOnce('ok')
    const start = Date.now()
    const result = await withRetry(fn, fastConfig)
    const elapsed = Date.now() - start
    expect(result).toBe('ok')
    // Retry-After=1s → 等待约 1000ms（允许 ±200ms 误差）
    expect(elapsed).toBeGreaterThanOrEqual(800)
    expect(elapsed).toBeLessThanOrEqual(1500)
  })

  it('429 无 Retry-After 头时使用指数退避', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new HttpError('Rate limit', 429, {}))
      .mockResolvedValueOnce('ok')
    // baseDelayMs=100, attempt=0 → 100 * 2^0 = 100ms，抖动 75~125ms
    const start = Date.now()
    const result = await withRetry(fn, { maxRetries: 3, baseDelayMs: 100, maxDelayMs: 10000 })
    const elapsed = Date.now() - start
    expect(result).toBe('ok')
    expect(elapsed).toBeGreaterThanOrEqual(50)
    expect(elapsed).toBeLessThanOrEqual(200)
  })

  it('maxRetries=3 时最多 4 次尝试（1+3）', async () => {
    const fn = vi.fn().mockRejectedValue(makeHttpError(502))
    await expect(withRetry(fn, fastConfig)).rejects.toThrow(HttpError)
    expect(fn).toHaveBeenCalledTimes(4) // 1 initial + 3 retries
  })

  it('退避延迟不超过 maxDelayMs 上限', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(makeHttpError(502))
      .mockRejectedValueOnce(makeHttpError(502))
      .mockResolvedValueOnce('ok')
    const start = Date.now()
    const result = await withRetry(fn, { maxRetries: 3, baseDelayMs: 5000, maxDelayMs: 10 })
    const elapsed = Date.now() - start
    expect(result).toBe('ok')
    // baseDelay=5000 > maxDelay=10，实际延迟应被限制在 ~10ms（±25% 抖动）
    expect(elapsed).toBeLessThan(50)
  })
})
