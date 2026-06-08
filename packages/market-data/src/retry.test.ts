import { Observable } from 'rxjs'
import { describe, expect, it, vi } from 'vitest'
import { withRetry, withRetryFn } from './retry'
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

// Mock 插件工厂
function createMockPlugin(overrides?: Partial<DataSourcePlugin>): DataSourcePlugin {
  return {
    id: 'mock',
    availableSymbols: async () => [],
    connect: async () => {},
    disconnect: async () => {},
    subscribe: () => new Observable(),
    unsubscribe: () => {},
    fetchHistorical: async () => [],
    ...overrides,
  }
}

describe('withRetry', () => {
  it('returns an object with same id', () => {
    const plugin = createMockPlugin()
    const wrapped = withRetry(plugin)
    expect(wrapped.id).toBe('mock')
  })

  it('delegates connect() to original plugin', async () => {
    const connect = vi.fn().mockResolvedValue(undefined)
    const plugin = createMockPlugin({ connect })
    const wrapped = withRetry(plugin)
    await wrapped.connect({})
    expect(connect).toHaveBeenCalledTimes(1)
  })

  it('delegates disconnect() to original plugin', async () => {
    const disconnect = vi.fn().mockResolvedValue(undefined)
    const plugin = createMockPlugin({ disconnect })
    const wrapped = withRetry(plugin)
    await wrapped.disconnect()
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it('delegates subscribe() to original plugin', () => {
    const subscribe = vi.fn().mockReturnValue(new Observable())
    const plugin = createMockPlugin({ subscribe })
    const wrapped = withRetry(plugin)
    wrapped.subscribe('TEST:SYM')
    expect(subscribe).toHaveBeenCalledWith('TEST:SYM')
  })

  it('delegates unsubscribe() to original plugin', () => {
    const unsubscribe = vi.fn()
    const plugin = createMockPlugin({ unsubscribe })
    const wrapped = withRetry(plugin)
    wrapped.unsubscribe('TEST:SYM')
    expect(unsubscribe).toHaveBeenCalledWith('TEST:SYM')
  })

  it('wraps fetchHistorical() with retry', async () => {
    const fetchHistorical = vi.fn()
      .mockRejectedValueOnce(new Error('HTTP 500'))
      .mockResolvedValue([])
    const plugin = createMockPlugin({ fetchHistorical })
    const wrapped = withRetry(plugin, { maxRetries: 2, baseDelay: 10 })
    const result = await wrapped.fetchHistorical({
      type: 'candle',
      symbol: 'TEST:SYM',
      interval: '1h' as any,
      from: 0,
      to: 1000,
    })
    expect(result).toEqual([])
    expect(fetchHistorical).toHaveBeenCalledTimes(2)
  })

  it('wraps availableSymbols() with retry', async () => {
    const availableSymbols = vi.fn()
      .mockRejectedValueOnce(new Error('fetch failed'))
      .mockResolvedValue([{ exchange: 'TEST', base: 'SYM' }])
    const plugin = createMockPlugin({ availableSymbols })
    const wrapped = withRetry(plugin, { maxRetries: 2, baseDelay: 10 })
    const result = await wrapped.availableSymbols()
    expect(result).toEqual([{ exchange: 'TEST', base: 'SYM' }])
    expect(availableSymbols).toHaveBeenCalledTimes(2)
  })
})
