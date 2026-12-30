import type { FastifyReply, FastifyRequest } from 'fastify'
import type { JwtPayload, UserRole } from '@hon/edgeloop-types'
import { verifyToken } from './jwt'

// ponytail: tsup dts 构建隔离外部包 ambient 声明，FastifyRequest.user 增强的唯一归属即此处（core-types 不依赖 fastify）
declare module 'fastify' {
  interface FastifyRequest {
    /** 认证中间件注入的用户身份。未认证时为 undefined。 */
    user?: {
      userId: string
      role: UserRole
    }
  }
}

/**
 * 全局 JWT 认证中间件。
 *
 * 从 `Authorization: Bearer <token>` 头提取并校验 JWT。
 * 校验通过后将 `{ userId, role }` 注入 `request.user`。
 *
 * **兼容模式**：若环境变量 `JWT_SECRET` 未设置（开发环境），
 * 自动注入 `{ userId: process.env.DEFAULT_USER_ID ?? 'dev-user', role: 'admin' }`，
 * 所有请求免认证放行。回退用户 ID 可由 `DEFAULT_USER_ID` 配置，
 * 以满足 `trader_id` (UUID) 外键约束。
 *
 * @param request - Fastify 请求对象
 * @param reply - Fastify 响应对象
 *
 * @example
 * ```typescript
 * app.get('/protected', { preHandler: requireAuth }, handler)
 * ```
 */
export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  // 兼容模式：仅在开发环境且 JWT_SECRET 未设置时注入默认开发用户
  if (!process.env.JWT_SECRET) {
    if (process.env.NODE_ENV !== 'production') {
      request.user = { userId: process.env.DEFAULT_USER_ID ?? 'dev-user', role: 'admin' }
      return
    }
    // 生产环境缺少 JWT_SECRET 是配置错误，拒绝所有请求
    return reply.status(500).send({
      code: 'SERVER_CONFIG_ERROR',
      message: '认证服务未配置',
    })
  }

  const header = request.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return reply.status(401).send({
      code: 'AUTH_MISSING_TOKEN',
      message: '缺少认证令牌',
    })
  }

  const token = header.slice(7)
  try {
    const payload: JwtPayload = verifyToken(token)
    request.user = { userId: payload.sub, role: payload.role }
  } catch {
    return reply.status(401).send({
      code: 'AUTH_INVALID_TOKEN',
      message: '令牌无效或已过期',
    })
  }
}

/**
 * 角色守卫中间件工厂。
 *
 * 在 `requireAuth` 之后执行，校验当前用户的角色是否在允许列表中。
 * 未认证或角色不匹配时返回 403。
 *
 * @param allowedRoles - 允许访问的角色列表
 * @returns Fastify preHandler 函数
 *
 * @example
 * ```typescript
 * app.get('/admin/users', {
 *   preHandler: [requireAuth, requireRole('admin')]
 * }, handler)
 * ```
 */
export function requireRole(
  ...allowedRoles: UserRole[]
): (request: FastifyRequest, reply: FastifyReply) => Promise<void> {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const role = request.user?.role
    if (!role || !allowedRoles.includes(role)) {
      return reply.status(403).send({
        code: 'FORBIDDEN',
        message: `需要角色: ${allowedRoles.join(' 或 ')}`,
      })
    }
  }
}
