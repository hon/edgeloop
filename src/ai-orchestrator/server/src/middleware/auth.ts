import type { FastifyReply, FastifyRequest } from 'fastify'
import { ErrorCodes } from '@hon/trading-agents/errors'

/**
 * 从环境变量读取的 API Key。
 * 如果未设置（开发模式），认证检查自动跳过所有请求。
 */
const API_KEY = process.env.ORCHESTRATOR_API_KEY

/**
 * 请求认证中间件。
 *
 * 要求请求头 `X-API-Key` 的值与 `ORCHESTRATOR_API_KEY` 环境变量匹配。
 * 若环境变量未设置（开发模式），所有请求免认证。
 *
 * @param request - Fastify 请求对象
 * @param reply - Fastify 响应对象
 */
export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  // 开发模式：未配置 API Key 时跳过认证
  if (!API_KEY) {
    return
  }

  const apiKey = request.headers['x-api-key']

  if (!apiKey || apiKey !== API_KEY) {
    return reply.status(401).send({
      code: ErrorCodes.SHARED_AUTH_FAILED.code,
      message: ErrorCodes.SHARED_AUTH_FAILED.message,
    })
  }
}
