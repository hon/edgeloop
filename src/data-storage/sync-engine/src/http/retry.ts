import { HttpError } from './http-error'

/** sleep 工具函数 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * 重试配置。
 *
 * maxRetries=0 表示仅尝试一次（不重试）。
 * maxRetries=3 表示初次 + 最多 3 次重试 = 共 4 次尝试。
 */
export interface RetryConfig {
  /** 最大重试次数（默认 3）。0 = 不重试 */
  maxRetries: number
  /** 初始退避延迟 ms（默认 1000） */
  baseDelayMs?: number
  /** 最大退避延迟 ms（默认 30000） */
  maxDelayMs?: number
}

/**
 * 是否可重试的错误类型。
 *
 * @param err - 捕获的错误对象
 */
function isRetryable(err: unknown): boolean {
  if (err instanceof HttpError) {
    // 429 和 5xx 可重试，4xx（除 429）不可重试
    return err.status === 429 || err.status >= 500
  }
  // 网络层错误（ECONNRESET、ETIMEDOUT 等）统一视为可重试
  return true
}

/**
 * 计算重试退避延迟（指数退避 + 抖动）。
 *
 * 429 错误优先读 Retry-After 响应头；否则使用 baseDelay * 2^attempt 公式，
 * 上限 maxDelay，叠加 ±25% 随机抖动防止惊群效应。
 *
 * @param attempt - 当前重试次数（0-based）
 * @param baseMs - 基础延迟 ms
 * @param maxMs - 延迟上限 ms
 * @param lastError - 上一次的错误（用于读取 Retry-After 头）
 */
function calculateBackoff(
  attempt: number,
  baseMs: number,
  maxMs: number,
  lastError?: unknown,
): number {
  // 429 优先读 Retry-After 头
  if (lastError instanceof HttpError && lastError.status === 429) {
    const retryAfter = lastError.headers['retry-after']
    if (retryAfter) {
      const seconds = Number.parseInt(retryAfter, 10)
      if (!Number.isNaN(seconds)) return seconds * 1000
    }
  }

  const delay = Math.min(baseMs * Math.pow(2, attempt), maxMs)
  // ±25% 随机抖动，防止惊群效应
  const jitter = delay * (0.75 + Math.random() * 0.5)
  return Math.round(jitter)
}

/**
 * 带指数退避重试的请求包装器。
 *
 * 对可重试错误（429、5xx、网络层错误）自动重试，4xx（除 429）立即抛出。
 * 退避延迟使用指数公式 + 随机抖动，避免惊群效应。
 *
 * @param requestFn - 返回 Promise 的请求函数
 * @param config - 重试配置
 * @returns 请求成功的结果
 * @throws 重试耗尽后抛出最后一次错误
 *
 * @example
 * ```ts
 * const data = await withRetry(
 *   () => client.getKlines(query),
 *   { maxRetries: 5, baseDelayMs: 1000 },
 * )
 * ```
 */
export async function withRetry<T>(
  requestFn: () => Promise<T>,
  config: RetryConfig,
): Promise<T> {
  const maxAttempts = config.maxRetries + 1 // 初次 + N 次重试
  const baseDelay = config.baseDelayMs ?? 1000
  const maxDelay = config.maxDelayMs ?? 30000
  let lastError: Error | undefined

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await requestFn()
    } catch (err) {
      lastError = err as Error
      if (!isRetryable(err)) throw err
      // 最后一次尝试失败，不再等待直接抛出
      if (attempt === maxAttempts - 1) throw err
      const delay = calculateBackoff(attempt, baseDelay, maxDelay, err)
      await sleep(delay)
    }
  }
  // 理论上不可达（循环内已处理所有路径），保留作为防御性兜底
  throw lastError!
}
