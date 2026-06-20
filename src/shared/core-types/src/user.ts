/**
 * 用户身份类型定义。
 *
 * 系统全局共享的用户身份表示，所有层通过 import '@hon/trading-agents-types' 使用。
 *
 * @see {@link ../../../../openspec/specs/shared--core-types--user/spec.md} 完整设计规范
 */
import type { FastifyRequest } from 'fastify'

/**
 * 系统用户角色。
 *
 * 对应架构概述 §6.3 `ToolDefinition.requiredRole` 的角色定义。
 * - `'admin'`   系统管理员，可管理同步、用户、全局配置
 * - `'trader'`  交易员，可创建/管理策略、查看持仓、执行交易
 * - `'analyst'` 分析师，可查看行情/信号/报告，不可执行交易
 * - `'user'`    基础用户，只读访问
 */
export type UserRole = 'admin' | 'trader' | 'analyst' | 'user'

/**
 * 数据库中用户记录的 TypeScript 表示。
 *
 * 密码哈希不包含在此接口中，不应泄漏到前端。
 * API 响应中需在序列化前排除 `passwordHash` 字段。
 */
export interface User {
  /** 用户唯一标识 (UUID) */
  id: string
  /** 登录用户名 */
  username: string
  /** 显示名称，可为空 */
  displayName: string | null
  /** 用户角色 */
  role: UserRole
  /** 邮箱地址，可为空 */
  email: string | null
  /** 账号是否激活 */
  isActive: boolean
  /** 创建时间 (ISO 8601) */
  createdAt: string
  /** 最后更新时间 (ISO 8601) */
  updatedAt: string
  /** 最后登录时间 (ISO 8601)，可为空 */
  lastLoginAt: string | null
}

/**
 * JWT Payload — 嵌入 token 中的用户身份信息。
 *
 * 保持最小化以减少 token 体积。
 */
export interface JwtPayload {
  /** Subject — 用户 ID (user.id) */
  sub: string
  /** 用户角色 */
  role: UserRole
  /** Issued At — 签发时间 (Unix 秒) */
  iat: number
  /** Expiration — 过期时间 (Unix 秒) */
  exp: number
}

/**
 * Fastify 请求上下文扩展 — 认证中间件解析 JWT 后注入。
 *
 * @example
 * ```typescript
 * app.post('/api/strategies', async (request) => {
 *   const userId = request.user!.userId
 *   // userId 由认证中间件保证非空
 * })
 * ```
 */
declare module 'fastify' {
  interface FastifyRequest {
    /** 认证中间件注入的用户身份。未认证时为 undefined。 */
    user?: {
      userId: string
      role: UserRole
    }
  }
}
