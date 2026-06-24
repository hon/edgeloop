import { describe, it, expect, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useApiCall } from './useApiCall'

describe('useApiCall', () => {
  it('should start with idle state', () => {
    const { result } = renderHook(() => useApiCall(() => Promise.resolve('data')))
    expect(result.current.state).toEqual({
      data: null,
      error: null,
      loading: false,
      autoRetrying: false,
      retryAttempt: 0,
      needsManualRetry: false,
    })
  })

  it('should set loading during execution', async () => {
    const { result } = renderHook(() => useApiCall(
      () => new Promise(() => {}), // never resolves
    ))

    act(() => { result.current.execute() })

    expect(result.current.state.loading).toBe(true)
    expect(result.current.state.data).toBeNull()
    expect(result.current.state.error).toBeNull()
  })

  it('should set data on success', async () => {
    const { result } = renderHook(() => useApiCall(() => Promise.resolve('hello')))

    await act(async () => { await result.current.execute() })

    expect(result.current.state.data).toBe('hello')
    expect(result.current.state.loading).toBe(false)
    expect(result.current.state.error).toBeNull()
  })

  it('should set error on failure with manual retry', async () => {
    const { result } = renderHook(() => useApiCall(
      () => Promise.reject(new Error('fail')),
      { retry: { maxRetries: 0 } },
    ))

    await act(async () => { await result.current.execute() })

    expect(result.current.state.error).toBe('fail')
    expect(result.current.state.loading).toBe(false)
    expect(result.current.state.needsManualRetry).toBe(true)
  })

  it('should reset state', async () => {
    const { result } = renderHook(() => useApiCall(() => Promise.resolve('data')))

    await act(async () => { await result.current.execute() })
    expect(result.current.state.data).toBe('data')

    act(() => { result.current.reset() })
    expect(result.current.state).toEqual({
      data: null,
      error: null,
      loading: false,
      autoRetrying: false,
      retryAttempt: 0,
      needsManualRetry: false,
    })
  })

  it('should auto-retry on retryable errors', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce('recovered')

    const { result } = renderHook(() => useApiCall(fn, { retry: { maxRetries: 1, baseDelay: 10 } }))

    await act(async () => { await result.current.execute() })

    expect(result.current.state.data).toBe('recovered')
    expect(result.current.state.loading).toBe(false)
    expect(result.current.state.error).toBeNull()
  })
})
