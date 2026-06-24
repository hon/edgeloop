import type { RetryOptions } from '../types'

/**
 * 延迟指定毫秒数后 resolve。
 *
 * @param ms - 等待的毫秒数
 * @returns 延迟结束后的 Promise
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 判断错误是否可重试：TypeError 视为网络错误可重试，
 * 携带 status 属性且为 5xx 的可重试，其余不可重试。
 *
 * @param error - 待判断的错误对象
 * @returns 是否可重试
 */
export function isRetryable(error: Error): boolean {
  if (error instanceof TypeError) return true
  const status = (error as any).status
  return typeof status === 'number' && status >= 500 && status < 600
}

/**
 * 自动重试包装器：对可重试错误进行指数退避重试。
 *
 * @param fn - 要执行的异步函数
 * @param options - 重试配置
 * @returns 函数执行成功时的返回值
 * @throws 当所有重试耗尽或遇到不可重试错误时抛出
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2
  const baseDelay = options?.baseDelay ?? 1000

  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      if (attempt < maxRetries && isRetryable(error as Error)) {
        const delay = baseDelay * Math.pow(2, attempt)
        await sleep(delay)
      } else {
        throw error
      }
    }
  }
}
