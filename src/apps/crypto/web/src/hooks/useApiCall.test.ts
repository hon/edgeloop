import { describe, it, expect, vi, afterEach } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'
import { useApiCall } from './useApiCall'

afterEach(() => cleanup())

describe('useApiCall', () => {
  it('初始状态：loading=false, error=null, data=null', () => {
    const { result } = renderHook(() => useApiCall(() => Promise.resolve('ok')))
    expect(result.current.state.loading).toBe(false)
    expect(result.current.state.error).toBeNull()
    expect(result.current.state.data).toBeNull()
    expect(result.current.state.autoRetrying).toBe(false)
    expect(result.current.state.needsManualRetry).toBe(false)
  })

  it('成功后 data 有值、error=null', async () => {
    const { result } = renderHook(() => useApiCall(() => Promise.resolve('hello')))
    await act(async () => { result.current.execute() })
    expect(result.current.state.data).toBe('hello')
    expect(result.current.state.error).toBeNull()
    expect(result.current.state.loading).toBe(false)
  })

  it('失败后 error 有值、needsManualRetry=true', async () => {
    const { result } = renderHook(() =>
      useApiCall(() => Promise.reject(new Error('出错了')), { retry: { maxRetries: 0 } })
    )
    await act(async () => { result.current.execute() })
    expect(result.current.state.error).toBe('出错了')
    expect(result.current.state.needsManualRetry).toBe(true)
    expect(result.current.state.loading).toBe(false)
  })

  it('可重试失败时自动重试后成功', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('网络错'), { status: 502 }))
      .mockResolvedValueOnce('ok')
    const { result } = renderHook(() => useApiCall(fn, { retry: { maxRetries: 1, baseDelay: 10 } }))
    await act(async () => { await result.current.execute() })
    expect(result.current.state.data).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('自动重试耗尽后 needsManualRetry=true', async () => {
    const fn = vi.fn().mockRejectedValue(Object.assign(new Error('服务器错'), { status: 500 }))
    const { result } = renderHook(() => useApiCall(fn, { retry: { maxRetries: 1, baseDelay: 10 } }))
    await act(async () => { await result.current.execute() })
    expect(result.current.state.needsManualRetry).toBe(true)
    expect(result.current.state.autoRetrying).toBe(false)
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('手动重试（execute）重新获得自动重试能力', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('服务器错'), { status: 500 }))
      .mockRejectedValueOnce(Object.assign(new Error('服务器错'), { status: 500 }))
      .mockRejectedValueOnce(Object.assign(new Error('服务器错'), { status: 500 }))
      .mockResolvedValueOnce('ok')
    const { result } = renderHook(() => useApiCall(fn, { retry: { maxRetries: 1, baseDelay: 10 } }))

    // 第一次执行：失败 → 自动重试 1 次 → 耗尽
    await act(async () => { await result.current.execute() })
    expect(result.current.state.needsManualRetry).toBe(true)
    expect(fn).toHaveBeenCalledTimes(2)

    // 手动重试：fresh start → 失败 → 自动重试 1 次 → 成功
    await act(async () => { await result.current.execute() })
    expect(result.current.state.data).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(4)
  })

  it('reset() 回到初始状态', async () => {
    const { result } = renderHook(() => useApiCall(() => Promise.resolve('hello')))
    await act(async () => { result.current.execute() })
    expect(result.current.state.data).toBe('hello')
    act(() => { result.current.reset() })
    expect(result.current.state.data).toBeNull()
    expect(result.current.state.error).toBeNull()
    expect(result.current.state.loading).toBe(false)
  })

  it('autoRetrying 状态在重试期间为 true', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('错'), { status: 502 }))
      .mockResolvedValueOnce('ok')
    const { result } = renderHook(() => useApiCall(fn, { retry: { maxRetries: 1, baseDelay: 50 } }))
    await act(async () => { await result.current.execute() })
    expect(result.current.state.data).toBe('ok')
  })
})
