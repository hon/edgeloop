/**
 * 策略 CRUD 路由模块 — trading 聚合服务的子路由。
 *
 * 提供 RESTful API 对 PG `strategies` 表进行增删改查。
 * 作为 Fastify plugin 注册，外层 entry 通过 `app.register(routes, { prefix: '/api', ...opts })` 挂载。
 *
 * @example
 * ```ts
 * import strategiesRoutes from './strategies'
 * await app.register(strategiesRoutes, {
 *   prefix: '/api',
 *   sql: postgres(DATABASE_URL),
 *   defaultUserId: 'dev-user',
 * })
 * ```
 */
import type { FastifyInstance } from 'fastify'

/**
 * SqlClient — postgres.js 模板字面量 SQL 客户端。
 *
 * 使用 minimal type 而非 postgres.js 原生类型：库的原生类型在 plugin 注入场景下存在泛型签名兼容问题。
 * 类型安全由调用方（index.ts）保证——它传入真实的 postgres() 返回实例。
 *
 * @privateRemarks 之前尝试过 `import type { Sql } from 'postgres'` / `ReturnType<typeof postgres>`，
 *   均与 plugin register 的泛型参数推断冲突。此方案将 sql 抽象为 `unknown`，保持代码可读而不做无谓的类型体操。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SqlClient = any

/**
 * 策略路由插件的注入选项。
 *
 * 通过 Fastify {@link https://fastify.dev/docs/latest/Reference/Plugins plugin register}
 * 的 opts 传入 PG 连接与默认用户 ID，避免路由模块自行创建连接池。
 */
export interface StrategiesRoutesOpts {
  /** postgres.js 模板字面量 SQL 客户端，由上层入口注入 */
  sql: SqlClient
  /** 无 auth 阶段使用的默认用户 ID */
  defaultUserId: string
}

/** 策略返回类型 */
interface Strategy {
  strategy_id: string
  name: string
  detail_description: string | null
  market_type: string
  status: string
  created_at: number
  updated_at: number
}

/**
 * 注册策略 CRUD 路由。
 *
 * @param app - Fastify 实例
 * @param opts - 注入的 SQL 客户端和默认用户 ID
 */
export default async function strategiesRoutes(
  app: FastifyInstance,
  opts: StrategiesRoutesOpts,
): Promise<void> {
  const { sql, defaultUserId } = opts
  const validStatus = ['active', 'inactive', 'draft']

  // ── 策略列表 ──
  app.get('/strategies', async () => {
    const rows = await sql<Strategy[]>`
      SELECT strategy_id, name, detail_description, market_type, status,
             extract(epoch from created_at)::bigint * 1000 as created_at,
             extract(epoch from updated_at)::bigint * 1000 as updated_at
      FROM strategies
      ORDER BY created_at DESC
    `
    return rows
  })

  // ── 创建策略 ──
  app.post<{ Body: { name: string; detail_description?: string; status?: string } }>(
    '/strategies',
    async (request, reply) => {
      const { name, detail_description, status } = request.body
      if (!name || typeof name !== 'string' || !name.trim()) {
        return reply.status(400).send({ error: 'name 为必填字段' })
      }
      const finalStatus = status && validStatus.includes(status) ? status : 'draft'

      const strategyId = `strat_${crypto.randomUUID()}`
      const rows = await sql<Strategy[]>`
        INSERT INTO strategies (strategy_id, user_id, name, detail_description, market_type, status)
        VALUES (${strategyId}, ${defaultUserId}, ${name.trim()}, ${detail_description?.trim() ?? null}, 'crypto', ${finalStatus})
        RETURNING strategy_id, name, detail_description, market_type, status,
                  extract(epoch from created_at)::bigint * 1000 as created_at,
                  extract(epoch from updated_at)::bigint * 1000 as updated_at
      `
      return reply.status(201).send(rows[0])
    },
  )

  // ── 策略详情 ──
  app.get<{ Params: { id: string } }>('/strategies/:id', async (request, reply) => {
    const rows = await sql<Strategy[]>`
      SELECT strategy_id, name, detail_description, market_type, status,
             extract(epoch from created_at)::bigint * 1000 as created_at,
             extract(epoch from updated_at)::bigint * 1000 as updated_at
      FROM strategies
      WHERE strategy_id = ${request.params.id}
    `
    if (rows.length === 0) return reply.status(404).send({ error: '策略不存在' })
    return rows[0]
  })

  // ── 更新策略 ──
  app.put<{ Params: { id: string }; Body: { name?: string; detail_description?: string; status?: string } }>(
    '/strategies/:id',
    async (request, reply) => {
      const existing = await sql`SELECT strategy_id FROM strategies WHERE strategy_id = ${request.params.id}`
      if (existing.length === 0) return reply.status(404).send({ error: '策略不存在' })

      const { name, detail_description, status } = request.body

      const rows = await sql<Strategy[]>`
        UPDATE strategies SET
          name               = COALESCE(${name?.trim() ?? null}, name),
          detail_description = COALESCE(${detail_description?.trim() ?? null}, detail_description),
          status             = CASE WHEN ${status != null} AND ${status} IN (${validStatus[0]}, ${validStatus[1]}, ${validStatus[2]})
                                THEN ${status} ELSE status END,
          updated_at         = now()
        WHERE strategy_id = ${request.params.id}
        RETURNING strategy_id, name, detail_description, market_type, status,
                  extract(epoch from created_at)::bigint * 1000 as created_at,
                  extract(epoch from updated_at)::bigint * 1000 as updated_at
      `
      return rows[0]
    },
  )
}
