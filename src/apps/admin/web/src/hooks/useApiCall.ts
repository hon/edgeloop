import { useState, useCallback, useRef } from 'react'

export interface ApiCallState<T> {
  data: T | null
  error: string | null
  loading: boolean
  autoRetrying: boolean
  retryAttempt: number
  needsManualRetry: boolean
}

/**
 * 管理 API 调用的全生命周期：loading / 自动重试 / 手动重试 / 成功 / 失败。
 *
 * 复用自 scanner UI 的 `useApiCall` hook。
 *
 * @param fetcher - 实际的 API 调用函数
 * @returns state, execute, reset
 */
export function useApiCall<T>(fetcher: () => Promise<T>) {
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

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

    const maxRetries = 2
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
          (typeof (error as unknown as { status?: number }).status === 'number' &&
            (error as unknown as { status: number }).status >= 500)

        if (isRetryable && attempt < maxRetries) {
          attempt++
          const delay = 1000 * Math.pow(2, attempt - 1)
          setState(prev => ({
            ...prev,
            autoRetrying: true,
            retryAttempt: attempt,
          }))
          await new Promise(r => setTimeout(r, delay))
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
