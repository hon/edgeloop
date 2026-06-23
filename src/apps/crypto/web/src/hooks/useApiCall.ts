import { useState, useCallback, useRef } from 'react'
import type { RetryOptions } from '../types'

export interface ApiCallState<T> {
  data: T | null
  error: string | null
  loading: boolean
  autoRetrying: boolean
  retryAttempt: number
  needsManualRetry: boolean
}

interface UseApiCallOptions {
  retry?: RetryOptions
}

const DEFAULT_RETRY: RetryOptions = { maxRetries: 2, baseDelay: 1000 }

/**
 * 管理 API 调用的全生命周期：loading / 自动重试 / 手动重试 / 成功 / 失败。
 *
 * @param fetcher - 实际的 API 调用函数
 * @param options - 可选的配置项（retry 策略）
 * @returns state, execute, reset
 */
export function useApiCall<T>(
  fetcher: () => Promise<T>,
  options?: UseApiCallOptions,
) {
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const retryRef = useRef({ ...DEFAULT_RETRY, ...options?.retry })
  retryRef.current = { ...DEFAULT_RETRY, ...options?.retry }

  const [state, setState] = useState<ApiCallState<T>>({
    data: null,
    error: null,
    loading: false,
    autoRetrying: false,
    retryAttempt: 0,
    needsManualRetry: false,
  })

  const execute = useCallback(async () => {
    setState({
      data: null,
      error: null,
      loading: true,
      autoRetrying: false,
      retryAttempt: 0,
      needsManualRetry: false,
    })

    const opts = retryRef.current
    let attempt = 0

    while (true) {
      try {
        const result = await fetcherRef.current()
        setState({
          data: result,
          error: null,
          loading: false,
          autoRetrying: false,
          retryAttempt: 0,
          needsManualRetry: false,
        })
        return
      } catch (err) {
        const error = err as Error
        const isRetryable =
          error instanceof TypeError ||
          (typeof (error as any).status === 'number' && (error as any).status >= 500)
        const maxRetries = opts.maxRetries ?? 2

        if (isRetryable && attempt < maxRetries) {
          attempt++
          const delay = (opts.baseDelay ?? 1000) * Math.pow(2, attempt - 1)
          setState({
            data: null,
            error: null,
            loading: true,
            autoRetrying: true,
            retryAttempt: attempt,
            needsManualRetry: false,
          })
          await new Promise((r) => setTimeout(r, delay))
        } else {
          setState({
            data: null,
            error: error.message,
            loading: false,
            autoRetrying: false,
            retryAttempt: 0,
            needsManualRetry: true,
          })
          return
        }
      }
    }
  }, [])

  const reset = useCallback(() => {
    setState({
      data: null,
      error: null,
      loading: false,
      autoRetrying: false,
      retryAttempt: 0,
      needsManualRetry: false,
    })
  }, [])

  return { state, execute, reset }
}
