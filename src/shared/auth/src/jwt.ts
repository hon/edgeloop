/**
 * JWT 签发与校验工具。
 *
 * 对称加密（HS256），密钥从环境变量 JWT_SECRET 读取。
 * 过期时间从 JWT_EXPIRES_IN 读取，默认 24h。
 *
 * @see {@link ../../../../openspec/specs/shared--auth/spec.md} 完整设计规范
 */
import jwt from 'jsonwebtoken'
import type { JwtPayload, UserRole } from '@hon/edgeloop-types'

/** 合法角色集合，用于运行时校验 */
const VALID_ROLES: ReadonlySet<string> = new Set(['admin', 'trader', 'analyst', 'user'])

/**
 * 签发 JWT token。
 *
 * @param userId - 用户 ID（对应 User.id）
 * @param role - 用户角色
 * @returns 签发的 JWT 字符串
 * @throws {Error} 若环境变量 JWT_SECRET 未设置或长度不足 32 字符
 */
export function signToken(userId: string, role: UserRole): string {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET 未配置或长度不足（至少 256-bit / 32 字符）')
  }

  const expiresIn = (process.env.JWT_EXPIRES_IN ?? '24h') as jwt.SignOptions['expiresIn']

  return jwt.sign(
    { role },
    secret,
    {
      subject: userId,
      expiresIn,
    },
  )
}

/**
 * 校验 JWT token 并返回解析后的 payload。
 *
 * @param token - Bearer token 字符串
 * @returns 解析后的 JWT payload
 * @throws {Error} 若 token 无效、过期、签名错误或角色非法
 */
export function verifyToken(token: string): JwtPayload {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET 未配置或长度不足')
  }

  const payload = jwt.verify(token, secret) as jwt.JwtPayload

  if (!payload.sub || !payload.iat || !payload.exp) {
    throw new Error('JWT payload 缺失必要字段')
  }

  if (!VALID_ROLES.has(payload.role)) {
    throw new Error(`非法的角色值: ${payload.role}`)
  }

  return {
    sub: payload.sub,
    role: payload.role as UserRole,
    iat: payload.iat,
    exp: payload.exp,
  }
}
