/**
 * Strategies Service — 策略 CRUD 后端服务。
 *
 * 提供 RESTful API 对 PG `strategies` 表进行增删改查。
 * 独立 Fastify 进程，默认端口 3003。
 *
 * @example
 * ```bash
 * pnpm --filter @hon/edgeloop/service-strategies start
 * ```
 */
import Fastify from 'fastify'
import postgres from 'postgres'

const PORT = Number(process.env.STRATEGIES_PORT) || 3003
const HOST = process.env.HOST || '0.0.0.0'
const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('错误: DATABASE_URL 环境变量未设置')
  process.exit(1)
}

// 默认用户 ID（无 auth 阶段使用），由部署者配置
const DEFAULT_USER_ID = process.env.DEFAULT_USER_ID
if (!DEFAULT_USER_ID) {
  console.error('错误: DEFAULT_USER_ID 环境变量未设置')
  process.exit(1)
}

const sql = postgres(DATABASE_URL)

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

async function main() {
  const app = Fastify({ logger: true })

  // CORS
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Access-Control-Allow-Origin', '*')
    reply.header('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS')
    reply.header('Access-Control-Allow-Headers', 'Content-Type')
    if (request.method === 'OPTIONS') return reply.status(204).send()
  })

  // 健康检查
  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // ── 策略列表 ──
  app.get('/api/strategies', async () => {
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
  app.post<{ Body: { name: string; detail_description?: string; status?: string } }>('/api/strategies', async (request, reply) => {
    const { name, detail_description, status } = request.body
    if (!name || typeof name !== 'string' || !name.trim()) {
      return reply.status(400).send({ error: 'name 为必填字段' })
    }
    const validStatus = ['active', 'inactive', 'draft']
    const finalStatus = status && validStatus.includes(status) ? status : 'draft'

    const strategyId = `strat_${crypto.randomUUID()}`
    const rows = await sql<Strategy[]>`
      INSERT INTO strategies (strategy_id, user_id, name, detail_description, market_type, status)
      VALUES (${strategyId}, ${DEFAULT_USER_ID}, ${name.trim()}, ${detail_description?.trim() ?? null}, 'crypto', ${finalStatus})
      RETURNING strategy_id, name, detail_description, market_type, status,
                extract(epoch from created_at)::bigint * 1000 as created_at,
                extract(epoch from updated_at)::bigint * 1000 as updated_at
    `
    return reply.status(201).send(rows[0])
  })

  // ── 策略详情 ──
  app.get<{ Params: { id: string } }>('/api/strategies/:id', async (request, reply) => {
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
    '/api/strategies/:id', async (request, reply) => {
      const existing = await sql`SELECT strategy_id FROM strategies WHERE strategy_id = ${request.params.id}`
      if (existing.length === 0) return reply.status(404).send({ error: '策略不存在' })

      const { name, detail_description, status } = request.body
      const validStatus = ['active', 'inactive', 'draft']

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

  try {
    await app.listen({ port: PORT, host: HOST })
    console.log(`[strategies] listening on ${HOST}:${PORT}`)
  } catch (err) {
    console.error('[strategies] failed to start:', err)
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('[strategies] fatal:', err)
  process.exit(1)
})
