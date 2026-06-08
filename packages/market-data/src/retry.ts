import type { DataSourcePlugin } from './plugin'

/** 重试配置 */
export interface RetryOptions {
  /** 最大重试次数（不算首次调用），默认 2 */
  maxRetries?: number
  /** 基础延迟 (ms)，默认 1000 */
  baseDelay?: number
  /**
   * 自定义可重试判断函数。
   * 默认规则：HTTP 5xx 或网络错误关键词。
   */
  isRetryable?: (error: Error) => boolean
}

/** 默认可重试判断 */
function defaultIsRetryable(error: Error): boolean {
  const message = error.message
  if (/5\d{2}/.test(message)) return true
  if (/fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ENETUNREACH|network error|TLS 握手失败|代理连接失败/i.test(message)) return true
  return false
}

/**
 * 通用重试执行器。
 * 对可重试错误进行指数退避重试。
 *
 * @param fn - 要执行的异步函数
 * @param options - 重试配置
 * @returns 函数执行成功时的返回值
 * @throws 当重试耗尽或遇到不可重试错误时抛出
 */
export async function withRetryFn<T>(
  fn: () => Promise<T>,
  options?: RetryOptions,
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2
  const baseDelay = options?.baseDelay ?? 1000
  const isRetryable = options?.isRetryable ?? defaultIsRetryable

  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      if (attempt < maxRetries && isRetryable(error as Error)) {
        const delay = baseDelay * Math.pow(2, attempt)
        await new Promise((resolve) => setTimeout(resolve, delay))
      } else {
        throw error
      }
    }
  }
}
