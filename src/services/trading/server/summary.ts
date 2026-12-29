/**
 * 交易总结路由模块 — trading 聚合服务的子路由（Phase A 后端闭环）。
 *
 * 提供 RESTful API 对 PG `summary_templates` / `summaries` / `round_trips` 进行增删改查。
 * 作为 Fastify plugin 注册，外层 entry 通过 `app.register(routes, { prefix: '/api', sql })` 挂载。
 * 注册时自动建表（CREATE TABLE IF NOT EXISTS），幂等可重复执行。
 *
 * Phase C 鉴权已下沉：所有 summary 路由通过 `requireAuth` preHandler 鉴权，
 * `trader_id` 从 JWT（`request.user.userId`）解析，越权访问返回 403。
 *
 * @example
 * ```ts
 * import summaryRoutes from './summary'
 * await app.register(summaryRoutes, { prefix: '/api', sql })
 * ```
 */
import type { FastifyInstance } from 'fastify'
import { requireAuth } from '@hon/edgeloop-shared-auth'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { validateAnswer, type FieldDef } from './field-type-registry'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SqlClient = any

interface SummaryRoutesOpts {
  sql: SqlClient
}

export default async function summaryRoutes(
  app: FastifyInstance,
  opts: SummaryRoutesOpts,
): Promise<void> {
  const { sql } = opts

  // ── 自动建表（幂等） ──
  await sql`
    CREATE TABLE IF NOT EXISTS round_trips (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      trader_id       UUID NOT NULL REFERENCES users(id),
      instrument_id   UUID NOT NULL REFERENCES instruments(id),
      side            TEXT NOT NULL CHECK (side IN ('long', 'short')),
      strategy_id     VARCHAR(128),
      entry_order_ids TEXT[] NOT NULL DEFAULT '{}',
      exit_order_ids  TEXT[] NOT NULL DEFAULT '{}',
      entry_time      TIMESTAMPTZ NOT NULL,
      exit_time       TIMESTAMPTZ NOT NULL,
      net_pnl         NUMERIC(30,8),
      status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_round_trips_trader ON round_trips(trader_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_round_trips_instrument ON round_trips(instrument_id)`
  // fill_detail_ids：关联的 trade_fills.trade_id 列表（复盘细节，非聚合用）。OKX trade_id 全局唯一，
  // 回联以 (instrument_id, trade_id) 为锚；历史超 OKX /fills 窗口的 RoundTrip 该列为 {}。
  await sql`ALTER TABLE round_trips ADD COLUMN IF NOT EXISTS fill_detail_ids TEXT[] NOT NULL DEFAULT '{}'`

  await sql`
    CREATE TABLE IF NOT EXISTS summary_templates (
      id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      trader_id     UUID NOT NULL REFERENCES users(id),
      name          TEXT NOT NULL,
      strategy_id   VARCHAR(128),
      description   TEXT,
      fields        JSONB NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_summary_templates_trader ON summary_templates(trader_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_summary_templates_strategy ON summary_templates(strategy_id)`

  await sql`
    CREATE TABLE IF NOT EXISTS summaries (
      id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      trader_id         UUID NOT NULL REFERENCES users(id),
      round_trip_id     UUID NOT NULL REFERENCES round_trips(id),
      template_id       UUID REFERENCES summary_templates(id),
      template_snapshot JSONB,
      answers           JSONB NOT NULL,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (round_trip_id)
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS idx_summaries_trader ON summaries(trader_id)`
  await sql`CREATE INDEX IF NOT EXISTS idx_summaries_round_trip ON summaries(round_trip_id)`

  // ══════════════════════════════════════════
  //  模板 CRUD
  // ══════════════════════════════════════════
  app.get('/summary/templates', { preHandler: requireAuth }, async (request) => {
    const traderId = request.user!.userId
    const { strategy_id } = request.query as { strategy_id?: string }
    const rows = strategy_id
      ? await sql`SELECT * FROM summary_templates WHERE trader_id = ${traderId} AND strategy_id = ${strategy_id} ORDER BY updated_at DESC`
      : await sql`SELECT * FROM summary_templates WHERE trader_id = ${traderId} ORDER BY updated_at DESC`
    return rows
  })

  app.post<{ Body: { name: string; description?: string; strategy_id?: string; fields?: unknown[] } }>(
    '/summary/templates',
    { preHandler: requireAuth },
    async (request, reply) => {
      const traderId = request.user!.userId
      const { name, description, strategy_id, fields } = request.body
      if (!name || typeof name !== 'string' || !name.trim()) {
        return reply.status(400).send({ error: 'name 为必填字段' })
      }
      const rows = await sql`
        INSERT INTO summary_templates (trader_id, name, description, strategy_id, fields)
        VALUES (${traderId}, ${name.trim()}, ${description?.trim() ?? null},
                ${strategy_id ?? null}, ${sql.json(fields ?? [])})
        RETURNING *
      `
      return reply.status(201).send(rows[0])
    },
  )

  app.get<{ Params: { id: string } }>('/summary/templates/:id', { preHandler: requireAuth }, async (request, reply) => {
    const traderId = request.user!.userId
    const rows = await sql`SELECT * FROM summary_templates WHERE id = ${request.params.id}`
    if (rows.length === 0) return reply.status(404).send({ error: '模板不存在' })
    if (rows[0].trader_id !== traderId) return reply.status(403).send({ error: '无权访问该模板' })
    return rows[0]
  })

  app.put<{ Params: { id: string }; Body: { name?: string; description?: string; strategy_id?: string | null; fields?: unknown[] } }>(
    '/summary/templates/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const traderId = request.user!.userId
      const existing = await sql`SELECT id, trader_id FROM summary_templates WHERE id = ${request.params.id}`
      if (existing.length === 0) return reply.status(404).send({ error: '模板不存在' })
      if (existing[0].trader_id !== traderId) return reply.status(403).send({ error: '无权访问该模板' })
      const { name, description, strategy_id, fields } = request.body
      const rows = await sql`
        UPDATE summary_templates SET
          name        = COALESCE(${name?.trim() ?? null}, name),
          description = COALESCE(${description?.trim() ?? null}, description),
          strategy_id = CASE WHEN ${strategy_id !== undefined} THEN ${strategy_id ?? null} ELSE strategy_id END,
          fields      = CASE WHEN ${fields !== undefined} THEN ${sql.json(fields ?? [])} ELSE fields END,
          updated_at  = now()
        WHERE id = ${request.params.id}
        RETURNING *
      `
      return rows[0]
    },
  )

  app.delete<{ Params: { id: string } }>('/summary/templates/:id', { preHandler: requireAuth }, async (request, reply) => {
    const traderId = request.user!.userId
    const existing = await sql`SELECT id, trader_id FROM summary_templates WHERE id = ${request.params.id}`
    if (existing.length === 0) return reply.status(404).send({ error: '模板不存在' })
    if (existing[0].trader_id !== traderId) return reply.status(403).send({ error: '无权访问该模板' })
    await sql`DELETE FROM summaries WHERE template_id = ${request.params.id}`
    await sql`DELETE FROM summary_templates WHERE id = ${request.params.id}`
    return reply.status(204).send()
  })

  // ══════════════════════════════════════════
  //  总结 CRUD
  // ══════════════════════════════════════════
  app.get('/summary', { preHandler: requireAuth }, async (request) => {
    const traderId = request.user!.userId
    const { round_trip_id } = request.query as { round_trip_id?: string }
    if (round_trip_id) {
      const rows = await sql`SELECT * FROM summaries WHERE round_trip_id = ${round_trip_id} AND trader_id = ${traderId}`
      return rows
    }
    const rows = await sql`SELECT * FROM summaries WHERE trader_id = ${traderId} ORDER BY created_at DESC`
    return rows
  })

  app.post<{ Body: { round_trip_id: string; template_id?: string; answers: Record<string, unknown> } }>(
    '/summary',
    { preHandler: requireAuth },
    async (request, reply) => {
      const traderId = request.user!.userId
      const { round_trip_id, template_id, answers } = request.body
      if (!round_trip_id) return reply.status(400).send({ error: 'round_trip_id 为必填字段' })
      if (!answers || typeof answers !== 'object') return reply.status(400).send({ error: 'answers 必须为对象' })

      const rt = await sql`SELECT id FROM round_trips WHERE id = ${round_trip_id}`
      if (rt.length === 0) return reply.status(404).send({ error: 'round_trip 不存在' })

      // 取模板字段定义做类型校验 + 快照（仅限本人模板）
      let fields: FieldDef[] = []
      let snapshot = null
      if (template_id) {
        const tpl = await sql`SELECT id, trader_id, fields FROM summary_templates WHERE id = ${template_id}`
        if (tpl.length === 0) return reply.status(404).send({ error: '模板不存在' })
        if (tpl[0].trader_id !== traderId) return reply.status(403).send({ error: '无权使用该模板' })
        fields = (tpl[0].fields ?? []) as FieldDef[]
        snapshot = tpl[0].fields
      }

      // 服务端按字段类型校验 answers（不只信前端）
      for (const f of fields) {
        const r = validateAnswer(f, answers[f.id])
        if (!r.ok) return reply.status(400).send({ error: `字段 ${f.id} 校验失败: ${r.error}` })
      }

      const rows = await sql`
        INSERT INTO summaries (trader_id, round_trip_id, template_id, template_snapshot, answers)
        VALUES (${traderId}, ${round_trip_id}, ${template_id ?? null},
                ${snapshot != null ? sql.json(snapshot) : sql`NULL`}, ${sql.json(answers)})
        ON CONFLICT (round_trip_id) DO UPDATE SET
          template_id      = EXCLUDED.template_id,
          template_snapshot = EXCLUDED.template_snapshot,
          answers          = EXCLUDED.answers,
          updated_at       = now()
        RETURNING *
      `
      return reply.status(201).send(rows[0])
    },
  )

  app.get<{ Params: { id: string } }>('/summary/:id', { preHandler: requireAuth }, async (request, reply) => {
    const traderId = request.user!.userId
    const rows = await sql`SELECT * FROM summaries WHERE id = ${request.params.id}`
    if (rows.length === 0) return reply.status(404).send({ error: '总结不存在' })
    if (rows[0].trader_id !== traderId) return reply.status(403).send({ error: '无权访问该总结' })
    return rows[0]
  })

  app.put<{ Params: { id: string }; Body: { template_id?: string | null; answers?: Record<string, unknown> } }>(
    '/summary/:id',
    { preHandler: requireAuth },
    async (request, reply) => {
      const traderId = request.user!.userId
      const existing = await sql`SELECT id, trader_id FROM summaries WHERE id = ${request.params.id}`
      if (existing.length === 0) return reply.status(404).send({ error: '总结不存在' })
      if (existing[0].trader_id !== traderId) return reply.status(403).send({ error: '无权访问该总结' })
      const { template_id, answers } = request.body
      const rows = await sql`
        UPDATE summaries SET
          template_id = CASE WHEN ${template_id !== undefined} THEN ${template_id ?? null} ELSE template_id END,
          answers     = CASE WHEN ${answers !== undefined} THEN ${sql.json(answers ?? {})} ELSE answers END,
          updated_at  = now()
        WHERE id = ${request.params.id}
        RETURNING *
      `
      return rows[0]
    },
  )

  app.delete<{ Params: { id: string } }>('/summary/:id', { preHandler: requireAuth }, async (request, reply) => {
    const traderId = request.user!.userId
    const existing = await sql`SELECT id, trader_id FROM summaries WHERE id = ${request.params.id}`
    if (existing.length === 0) return reply.status(404).send({ error: '总结不存在' })
    if (existing[0].trader_id !== traderId) return reply.status(403).send({ error: '无权访问该总结' })
    await sql`DELETE FROM summaries WHERE id = ${request.params.id}`
    return reply.status(204).send()
  })

  // ── RoundTrip 列表（供前端选择，仅同进程内读） ──
  app.get('/summary/round-trips', { preHandler: requireAuth }, async (request) => {
    const traderId = request.user!.userId
    const rows = await sql`
      SELECT rt.*, i.exchange, i.symbol, i.name as instrument_name
      FROM round_trips rt
      LEFT JOIN instruments i ON i.id = rt.instrument_id
      WHERE rt.trader_id = ${traderId} AND rt.status = 'closed'
      ORDER BY rt.exit_time DESC
    `
    return rows
  })
}
