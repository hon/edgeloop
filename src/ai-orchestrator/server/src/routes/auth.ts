/**
 * 认证与用户管理路由。
 *
 * 提供 JWT 登录、当前用户查询和用户 CRUD（管理员专属）。
 * 路由需要数据库连接支持，通过 `registerAuthRoutes` 的 `getSql`
 * 参数注入 postgres.js 实例。
 *
 * @see {@link ../../../../openspec/changes/add-orchestrator-user-auth/specs/ai-orchestrator--server--auth/spec.md} 完整设计规范
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { User, UserRole } from '@hon/trading-agents-types'
import { signToken } from '../auth/jwt'
import { requireAuth, requireRole } from '../middleware/auth'
import bcrypt from 'bcrypt'
import type postgres from 'postgres'

/** Postgres row shape 与 TS User 接口之间的映射键 */
interface UserRow {
  id: string
  username: string
  password_hash: string
  display_name: string | null
  role: UserRole
  email: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  last_login_at: string | null
}

/**
 * 将 PG row 映射为 API 响应用的 User 对象（排除 password_hash）。
 */
function toUser(row: UserRow): User {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    email: row.email,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  }
}

/** 登录请求体 */
interface LoginBody {
  username: string
  password: string
}

/** 创建用户请求体 */
interface CreateUserBody {
  username: string
  password: string
  role: UserRole
  displayName?: string
  email?: string
}

/** 更新用户请求体 */
interface UpdateUserBody {
  role?: UserRole
  displayName?: string
  email?: string
  isActive?: boolean
}

/**
 * 注册认证与用户管理路由。
 *
 * @param app - Fastify 实例
 * @param getSql - 返回 postgres.js Sql 实例的函数（从 PgWriter 注入）
 */
export async function registerAuthRoutes(
  app: FastifyInstance,
  getSql: () => postgres.Sql
): Promise<void> {
  const sql = getSql()

  // ─── POST /auth/login ────────────────────────────────────────

  app.post('/auth/login', async (request: FastifyRequest, reply: FastifyReply) => {
    const { username, password } = request.body as LoginBody

    if (!username || !password) {
      return reply.status(400).send({ code: 'BAD_REQUEST', message: '用户名和密码不能为空' })
    }

    const rows: UserRow[] = await sql`
      SELECT * FROM users WHERE username = ${username} LIMIT 1
    `

    const user = rows[0]
    // 统一错误提示，不区分用户不存在 / 密码错误 / 已禁用，防止用户名枚举
    if (!user || !user.is_active) {
      return reply.status(401).send({ code: 'AUTH_INVALID_CREDENTIALS', message: '用户名或密码错误' })
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash)
    if (!passwordValid) {
      return reply.status(401).send({ code: 'AUTH_INVALID_CREDENTIALS', message: '用户名或密码错误' })
    }

    // 更新最后登录时间
    await sql`UPDATE users SET last_login_at = now() WHERE id = ${user.id}`

    const token = signToken(user.id, user.role as UserRole)

    return { token, user: toUser(user) }
  })

  // ─── POST /auth/logout ───────────────────────────────────────

  app.post('/auth/logout', { preHandler: requireAuth }, async (_request, reply) => {
    // 无状态 JWT，客户端丢弃 token 即可。服务端无需操作。
    return reply.status(204).send()
  })

  // ─── GET /auth/me ────────────────────────────────────────────

  app.get('/auth/me', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const rows: UserRow[] = await sql`SELECT * FROM users WHERE id = ${userId} AND is_active = TRUE LIMIT 1`

    if (!rows[0]) {
      return reply.status(401).send({ code: 'AUTH_INVALID_TOKEN', message: '用户不存在或已禁用' })
    }

    return toUser(rows[0])
  })

  // ─── GET /admin/users ────────────────────────────────────────

  app.get('/admin/users', {
    preHandler: [requireAuth, requireRole('admin')]
  }, async (_request) => {
    const rows: UserRow[] = await sql`SELECT * FROM users ORDER BY created_at DESC`
    return { users: rows.map(toUser) }
  })

  // ─── POST /admin/users ───────────────────────────────────────

  app.post('/admin/users', {
    preHandler: [requireAuth, requireRole('admin')]
  }, async (request, reply) => {
    const { username, password, role, displayName, email } = request.body as CreateUserBody

    if (!username || !password || !role) {
      return reply.status(400).send({ code: 'BAD_REQUEST', message: '用户名、密码和角色不能为空' })
    }

    // 检查用户名唯一性
    const existing = await sql`SELECT id FROM users WHERE username = ${username} LIMIT 1`
    if (existing.length > 0) {
      return reply.status(409).send({ code: 'CONFLICT', message: '用户名已存在' })
    }

    const passwordHash = await bcrypt.hash(password, 12)

    const rows: UserRow[] = await sql`
      INSERT INTO users (username, password_hash, role, display_name, email)
      VALUES (${username}, ${passwordHash}, ${role}, ${displayName ?? null}, ${email ?? null})
      RETURNING *
    `

    return reply.status(201).send(toUser(rows[0]))
  })

  // ─── PUT /admin/users/:id ────────────────────────────────────

  app.put('/admin/users/:id', {
    preHandler: [requireAuth, requireRole('admin')]
  }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { role, displayName, email, isActive } = request.body as UpdateUserBody

    const existing = await sql`SELECT id FROM users WHERE id = ${id} LIMIT 1`
    if (existing.length === 0) {
      return reply.status(404).send({ code: 'NOT_FOUND', message: '用户不存在' })
    }

    // 动态构建 UPDATE
    const updates: string[] = ['updated_at = now()']
    const values: unknown[] = []
    let paramIndex = 1

    if (role !== undefined) {
      updates.push(`role = $${paramIndex++}`)
      values.push(role)
    }
    if (displayName !== undefined) {
      updates.push(`display_name = $${paramIndex++}`)
      values.push(displayName)
    }
    if (email !== undefined) {
      updates.push(`email = $${paramIndex++}`)
      values.push(email)
    }
    if (isActive !== undefined) {
      updates.push(`is_active = $${paramIndex++}`)
      values.push(isActive)
    }

    const setClause = updates.join(', ')
    const rows: UserRow[] = await sql.unsafe(
      `UPDATE users SET ${setClause} WHERE id = $${paramIndex++} RETURNING *`,
      [...values, id]
    )

    return toUser(rows[0])
  })

  // ─── DELETE /admin/users/:id ─────────────────────────────────

  app.delete('/admin/users/:id', {
    preHandler: [requireAuth, requireRole('admin')]
  }, async (request, reply) => {
    const { id } = request.params as { id: string }

    const existing = await sql`SELECT id FROM users WHERE id = ${id} LIMIT 1`
    if (existing.length === 0) {
      return reply.status(404).send({ code: 'NOT_FOUND', message: '用户不存在' })
    }

    // 软删除
    await sql`UPDATE users SET is_active = FALSE, updated_at = now() WHERE id = ${id}`
    return reply.status(204).send()
  })
}
