import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import Fastify from 'fastify'
import { requireAuth, requireRole } from './auth'
import { signToken } from '../auth/jwt'

describe('auth middleware', () => {
  const validSecret = 'test-secret-at-least-256-bits-long-enough!!'

  beforeEach(() => {
    process.env.JWT_SECRET = validSecret
    process.env.JWT_EXPIRES_IN = '1h'
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  async function buildApp() {
    const app = Fastify()
    app.get('/protected', { preHandler: requireAuth }, async (request) => {
      return { userId: request.user?.userId, role: request.user?.role }
    })
    app.get('/admin-only', {
      preHandler: [requireAuth, requireRole('admin')]
    }, async () => ({ ok: true }))
    await app.ready()
    return app
  }

  describe('requireAuth', () => {
    it('有效 token 设置 request.user 并放行', async () => {
      const app = await buildApp()
      const token = signToken('user-abc', 'trader')

      const res = await app.inject({
        method: 'GET',
        url: '/protected',
        headers: { authorization: `Bearer ${token}` },
      })

      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({ userId: 'user-abc', role: 'trader' })
    })

    it('无 Authorization 头返回 401', async () => {
      const app = await buildApp()
      const res = await app.inject({ method: 'GET', url: '/protected' })

      expect(res.statusCode).toBe(401)
      expect(res.json().code).toBeDefined()
    })

    it('无效 token 返回 401', async () => {
      const app = await buildApp()
      const res = await app.inject({
        method: 'GET',
        url: '/protected',
        headers: { authorization: 'Bearer invalid-token-here' },
      })

      expect(res.statusCode).toBe(401)
    })

    it('过期 token 返回 401', async () => {
      process.env.JWT_EXPIRES_IN = '0s'
      const token = signToken('user-exp', 'trader')
      process.env.JWT_EXPIRES_IN = '1h'

      const app = await buildApp()
      const res = await app.inject({
        method: 'GET',
        url: '/protected',
        headers: { authorization: `Bearer ${token}` },
      })

      expect(res.statusCode).toBe(401)
    })

    it('兼容模式：JWT_SECRET 未设置时注入 dev-user（非生产环境）', async () => {
      delete process.env.JWT_SECRET
      process.env.NODE_ENV = 'development'
      const app = await buildApp()
      const res = await app.inject({ method: 'GET', url: '/protected' })

      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({ userId: 'dev-user', role: 'admin' })
    })

    it('生产环境缺少 JWT_SECRET 时返回 500', async () => {
      delete process.env.JWT_SECRET
      process.env.NODE_ENV = 'production'
      const app = await buildApp()
      const res = await app.inject({ method: 'GET', url: '/protected' })

      expect(res.statusCode).toBe(500)
      expect(res.json().code).toBe('SERVER_CONFIG_ERROR')
    })
  })

  describe('requireRole', () => {
    it('角色匹配时放行', async () => {
      const app = await buildApp()
      const token = signToken('admin-1', 'admin')

      const res = await app.inject({
        method: 'GET',
        url: '/admin-only',
        headers: { authorization: `Bearer ${token}` },
      })

      expect(res.statusCode).toBe(200)
    })

    it('角色不匹配时返回 403', async () => {
      const app = await buildApp()
      const token = signToken('trader-1', 'trader')

      const res = await app.inject({
        method: 'GET',
        url: '/admin-only',
        headers: { authorization: `Bearer ${token}` },
      })

      expect(res.statusCode).toBe(403)
    })

    it('未认证时返回 401（由 requireAuth 拦截，requireRole 不会被调用）', async () => {
      const app = await buildApp()
      const res = await app.inject({ method: 'GET', url: '/admin-only' })

      // requireAuth 先于 requireRole 执行，未认证时直接返回 401
      expect(res.statusCode).toBe(401)
    })
  })
})
