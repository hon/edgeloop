import { describe, it, expect, beforeAll } from 'vitest'
import { signToken, verifyToken } from '@hon/edgeloop-shared-auth'
import type { JwtPayload } from '@hon/edgeloop-types'

describe('jwt', () => {
  beforeAll(() => {
    process.env.JWT_SECRET = 'test-secret-key-32chars-minimum!!'
    process.env.JWT_EXPIRES_IN = '1h'
  })

  describe('signToken', () => {
    it('签发的 token 可以被 verifyToken 正确解析', () => {
      const token = signToken('user-123', 'trader')
      const payload = verifyToken(token)

      expect(payload.sub).toBe('user-123')
      expect(payload.role).toBe('trader')
      expect(payload.iat).toBeGreaterThan(0)
      expect(payload.exp).toBeGreaterThan(payload.iat)
    })

    it('auth payload 不含 user 接口的敏感字段', () => {
      const token = signToken('user-456', 'admin')
      const payload = verifyToken(token)

      // 不应包含 passwordHash 等敏感信息
      expect((payload as Record<string, unknown>).passwordHash).toBeUndefined()
      // 只包含定义的字段
      const keys = Object.keys(payload)
      expect(keys).toContain('sub')
      expect(keys).toContain('role')
      expect(keys).toContain('iat')
      expect(keys).toContain('exp')
    })

    it('JWT_SECRET 未配置时抛出异常', () => {
      const original = process.env.JWT_SECRET
      delete process.env.JWT_SECRET

      expect(() => signToken('user-1', 'trader')).toThrow(/JWT_SECRET/)

      process.env.JWT_SECRET = original
    })

    it('JWT_SECRET 长度不足 32 时抛出异常', () => {
      const original = process.env.JWT_SECRET
      process.env.JWT_SECRET = 'short'

      expect(() => signToken('user-1', 'trader')).toThrow(/长度不足/)

      process.env.JWT_SECRET = original
    })
  })

  describe('verifyToken', () => {
    it('无效 token 抛出异常', () => {
      expect(() => verifyToken('invalid-token')).toThrow()
    })

    it('过期 token 抛出异常', () => {
      // 签发一个 0 秒过期的 token
      process.env.JWT_EXPIRES_IN = '0s'
      const token = signToken('user-expired', 'trader')
      process.env.JWT_EXPIRES_IN = '1h' // 恢复

      expect(() => verifyToken(token)).toThrow()
    })

    it('错误密钥签发的 token 抛出异常', () => {
      const token = signToken('user-789', 'analyst')
      // 用不同密钥验证
      process.env.JWT_SECRET = 'different-secret-key-32chars-here!'
      expect(() => verifyToken(token)).toThrow()
      process.env.JWT_SECRET = 'test-secret-key-32chars-minimum!!'
    })
  })
})
