import { ErrorCodes } from './error-codes'
import type { ErrorCodeDef } from './error-codes'

/**
 * 根据错误码查找默认消息。
 *
 * @param code - 错误码
 * @returns 默认错误消息，未找到时返回通用消息
 */
function defaultMessage(code: number): string {
  const values = Object.values(ErrorCodes) as readonly ErrorCodeDef[]
  for (const def of values) {
    if (def.code === code) return def.message
  }
  return `未知错误 (code: ${code})`
}

/**
 * 统一应用错误类。
 *
 * 所有层级通过此类抛出业务异常，Fastify error handler 捕获后序列化为
 * `{ code: number, message: string }` JSON 响应。
 *
 * AI Agent 可根据 `code` 范围（`3xxxx`=风控不可重试、`4xxxx`=编排可重试）
 * 决定重试或降级策略。
 */
export class AppError extends Error {
  /**
   * @param code - 统一错误码
   * @param message - 可选，覆盖默认错误消息
   * @param details - 可选，附加调试数据
   */
  constructor(
    public readonly code: number,
    message?: string,
    public readonly details?: unknown,
  ) {
    super(message ?? defaultMessage(code))
    this.name = 'AppError'
  }
}
