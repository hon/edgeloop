/**
 * 盘前检查路由模块 — trading 聚合服务的子路由。
 *
 * 提供 RESTful API 对 PG `pretrade_templates` 和 `pretrade_checks` 表进行增删改查。
 * 作为 Fastify plugin 注册，外层 entry 通过 `app.register(routes, { prefix: '/api', sql })` 挂载。
 *
 * 注册时自动建表（CREATE TABLE IF NOT EXISTS），幂等可重复执行。
 *
 * 鉴权：所有路由通过 `requireAuth` preHandler 鉴权，`user_id` 从 JWT
 * （`request.user.userId`）解析；越权访问返回 403。
 *
 * @example
 * ```ts
 * import pretradeRoutes from './pretrade'
 * await app.register(pretradeRoutes, {
 *   prefix: '/api',
 *   sql: postgres(DATABASE_URL),
 * })
 * ```
 */
import type { FastifyInstance } from 'fastify'
import { requireAuth } from '@hon/edgeloop/shared-auth'

/**
 * SqlClient — postgres.js 模板字面量 SQL 客户端。
 * 与 strategies.ts 保持一致的 any 抽象，避免泛型兼容问题。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SqlClient = any

/** 盘前检查路由插件的注入选项 */
interface PretradeRoutesOpts {
  sql: SqlClient
}

/** 模版行类型 */
interface TemplateRow {
  id: string
  name: string
  description: string | null
  strategy_id: string | null
  strategy_name: string | null
  items: unknown
  status: unknown
  categories: unknown
  created_at: number
  updated_at: number
}

/** 检查记录行类型 */
interface CheckRow {
  id: string
  template_id: string
  template_name: string
  instrument_id: string | null
  instrument_name: string | null
  template: unknown
  answers: unknown
  status: string
  status_meta: unknown
  score: number | null
  note: string | null
  checked_at: number
  created_at: number
}

const VALID_STATUS = ['passed', 'failed', 'error'] as const

/**
 * 注册盘前检查 CRUD 路由。
 * 注册时自动创建表结构（幂等），无需手动执行迁移。
 */
export default async function pretradeRoutes(
  app: FastifyInstance,
  opts: PretradeRoutesOpts,
): Promise<void> {
  const { sql } = opts

  // ── 自动建表 + 加列（幂等） ──
  await sql`
    CREATE TABLE IF NOT EXISTS pretrade_templates (
      id              VARCHAR(128) NOT NULL PRIMARY KEY,
      name            VARCHAR(256) NOT NULL,
      description     TEXT,
      strategy_id     VARCHAR(128),
      items           JSONB NOT NULL DEFAULT '[]',
      user_id         UUID NOT NULL REFERENCES users(id),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `
  await sql`
    ALTER TABLE pretrade_templates
      ADD COLUMN IF NOT EXISTS user_id UUID NOT NULL REFERENCES users(id)
  `
  // 字段改名 suggestions → status
  await sql`
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='pretrade_templates' AND column_name='suggestions') THEN
        ALTER TABLE pretrade_templates RENAME COLUMN suggestions TO status;
      END IF;
    END $$
  `
  await sql`
    ALTER TABLE pretrade_templates
      ADD COLUMN IF NOT EXISTS status JSONB NOT NULL DEFAULT '[]'
  `
  await sql`
    ALTER TABLE pretrade_templates
      ADD COLUMN IF NOT EXISTS categories JSONB NOT NULL DEFAULT '[]'
  `

  // ── instruments 表（标的元数据） ──
  await sql`
    CREATE TABLE IF NOT EXISTS instruments (
      id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      exchange          VARCHAR(64)  NOT NULL,
      symbol            VARCHAR(64)  NOT NULL,
      market_type       VARCHAR(16)  NOT NULL CHECK (market_type IN ('crypto', 'a-stock')),
      instrument_type   VARCHAR(16)  NOT NULL CHECK (instrument_type IN ('spot', 'perpetual', 'future', 'option')),
      name              VARCHAR(256),
      status            VARCHAR(16)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'delisted')),
      metadata          JSONB        NOT NULL DEFAULT '{}',
      created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
      UNIQUE (exchange, symbol)
    )
  `

  // 从 kline_crypto 同步已存在的标的到 instruments 表（幂等）
  await sql`
    INSERT INTO instruments (exchange, symbol, name, market_type, instrument_type)
    SELECT DISTINCT exchange, symbol,
      -- 从 symbol 提取基础币种作为 name（如 'BTC-USDT' → 'BTC'）
      split_part(symbol, '-', 1),
      'crypto',
      'perpetual'
    FROM kline_crypto
    ON CONFLICT (exchange, symbol) DO NOTHING
  `

  // ── pretrade_checks 表（新结构：template 快照 + answers 作答 + instrument_id） ──
  await sql`
    CREATE TABLE IF NOT EXISTS pretrade_checks (
      id              VARCHAR(128) NOT NULL PRIMARY KEY,
      template_id     VARCHAR(128) NOT NULL REFERENCES pretrade_templates(id),
      instrument_id   UUID REFERENCES instruments(id),
      template        JSONB NOT NULL DEFAULT '{}',
      answers         JSONB NOT NULL DEFAULT '{}',
      status          VARCHAR(16)  NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('passed', 'failed', 'pending')),
      score           INTEGER,
      note            TEXT,
      user_id         UUID NOT NULL REFERENCES users(id),
      checked_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `
  await sql`
    ALTER TABLE pretrade_checks
      ADD COLUMN IF NOT EXISTS user_id UUID NOT NULL REFERENCES users(id)
  `
  await sql`
    ALTER TABLE pretrade_checks
      ADD COLUMN IF NOT EXISTS instrument_id UUID REFERENCES instruments(id)
  `
  await sql`
    ALTER TABLE pretrade_checks
      ADD COLUMN IF NOT EXISTS template JSONB NOT NULL DEFAULT '{}'
  `
  await sql`
    ALTER TABLE pretrade_checks
      ADD COLUMN IF NOT EXISTS answers JSONB NOT NULL DEFAULT '{}'
  `
  // 移除 status CHECK constraint（支持 'error' 等新状态值）
  await sql`
    ALTER TABLE pretrade_checks
      DROP CONSTRAINT IF EXISTS pretrade_checks_status_check
  `
  // status_meta 列：存储完整 status 对象 { type, rank, text }
  await sql`
    ALTER TABLE pretrade_checks
      ADD COLUMN IF NOT EXISTS status_meta JSONB
  `

  // ══════════════════════════════════════════
  //  模版 CRUD
  // ══════════════════════════════════════════

  // ── 模版列表 ──
  app.get('/pretrade/templates', { preHandler: requireAuth }, async (request) => {
    const userId = request.user!.userId
    const rows = await sql<TemplateRow[]>`
      SELECT pt.id, pt.name, pt.description, pt.strategy_id,
             COALESCE(s.name, '') as strategy_name, pt.items, pt.status, pt.categories,
             extract(epoch from pt.created_at)::bigint * 1000 as created_at,
             extract(epoch from pt.updated_at)::bigint * 1000 as updated_at
      FROM pretrade_templates pt
      LEFT JOIN strategies s ON pt.strategy_id = s.strategy_id
      WHERE pt.user_id = ${userId}
      ORDER BY pt.updated_at DESC
    `
    return rows
  })

  // ── 创建模版 ──
  app.post<{
    Body: { name: string; description?: string; strategy_id?: string; items?: unknown[]; status?: unknown[]; categories?: unknown[] }
  }>('/pretrade/templates', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const { name, description, strategy_id, items, status, categories } = request.body
    if (!name || typeof name !== 'string' || !name.trim()) {
      return reply.status(400).send({ error: 'name 为必填字段' })
    }

    const id = `ptmpl_${crypto.randomUUID()}`
    const rows = await sql<TemplateRow[]>`
      INSERT INTO pretrade_templates (id, name, description, strategy_id, items, status, categories, user_id)
      VALUES (${id}, ${name.trim()}, ${description?.trim() ?? null},
              ${strategy_id ?? null}, ${sql.json(items ?? [])}, ${sql.json(status ?? [])}, ${sql.json(categories ?? [])}, ${userId})
      RETURNING id, name, description, strategy_id,
        (SELECT COALESCE(s.name, '') FROM strategies s WHERE s.strategy_id = pretrade_templates.strategy_id) as strategy_name,
        items, status, categories,
        extract(epoch from created_at)::bigint * 1000 as created_at,
        extract(epoch from updated_at)::bigint * 1000 as updated_at
    `
    return reply.status(201).send(rows[0])
  })

  // ── 模版详情 ──
  app.get<{ Params: { id: string } }>('/pretrade/templates/:id', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const rows = await sql<TemplateRow[]>`
      SELECT pt.id, pt.name, pt.description, pt.strategy_id, pt.user_id,
             COALESCE(s.name, '') as strategy_name, pt.items, pt.status, pt.categories,
             extract(epoch from pt.created_at)::bigint * 1000 as created_at,
             extract(epoch from pt.updated_at)::bigint * 1000 as updated_at
      FROM pretrade_templates pt
      LEFT JOIN strategies s ON pt.strategy_id = s.strategy_id
      WHERE pt.id = ${request.params.id}
    `
    if (rows.length === 0) return reply.status(404).send({ error: '模版不存在' })
    if (rows[0].user_id !== userId) return reply.status(403).send({ error: '无权访问该模版' })
    return rows[0]
  })

  // ── 更新模版 ──
  app.put<{
    Params: { id: string }
    Body: { name?: string; description?: string; strategy_id?: string | null; items?: unknown[]; status?: unknown[]; categories?: unknown[] }
  }>('/pretrade/templates/:id', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const existing = await sql`SELECT id, user_id FROM pretrade_templates WHERE id = ${request.params.id}`
    if (existing.length === 0) return reply.status(404).send({ error: '模版不存在' })
    if (existing[0].user_id !== userId) return reply.status(403).send({ error: '无权访问该模版' })

    const { name, description, strategy_id, items, status, categories } = request.body

    const rows = await sql<TemplateRow[]>`
      UPDATE pretrade_templates SET
        name        = COALESCE(${name?.trim() ?? null}, name),
        description = COALESCE(${description?.trim() ?? null}, description),
        strategy_id = CASE WHEN ${strategy_id !== undefined} THEN ${strategy_id ?? null} ELSE strategy_id END,
        items       = CASE WHEN ${items !== undefined} THEN ${sql.json(items ?? [])} ELSE items END,
        status = CASE WHEN ${status !== undefined} THEN ${sql.json(status ?? [])} ELSE status END,
        categories  = CASE WHEN ${categories !== undefined} THEN ${sql.json(categories ?? [])} ELSE categories END,
        updated_at  = now()
      WHERE id = ${request.params.id}
      RETURNING id, name, description, strategy_id,
        (SELECT COALESCE(s.name, '') FROM strategies s WHERE s.strategy_id = pretrade_templates.strategy_id) as strategy_name,
        items, status, categories,
        extract(epoch from created_at)::bigint * 1000 as created_at,
        extract(epoch from updated_at)::bigint * 1000 as updated_at
    `
    return rows[0]
  })

  // ── 删除模版（同时删除关联的检查记录） ──
  app.delete<{ Params: { id: string } }>('/pretrade/templates/:id', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const existing = await sql`SELECT id, user_id FROM pretrade_templates WHERE id = ${request.params.id}`
    if (existing.length === 0) return reply.status(404).send({ error: '模版不存在' })
    if (existing[0].user_id !== userId) return reply.status(403).send({ error: '无权访问该模版' })

    await sql`DELETE FROM pretrade_checks WHERE template_id = ${request.params.id}`
    await sql`DELETE FROM pretrade_templates WHERE id = ${request.params.id}`
    return reply.status(204).send()
  })

  // ══════════════════════════════════════════
  //  检查记录 CRUD
  // ══════════════════════════════════════════

  // ── 检查记录列表 ──
  app.get('/pretrade/checks', { preHandler: requireAuth }, async (request) => {
    const userId = request.user!.userId
    const rows = await sql<CheckRow[]>`
      SELECT pc.id, pc.template_id,
             COALESCE(pt.name, '') as template_name,
             pc.instrument_id,
             COALESCE(i.name, '') as instrument_name,
             pc.template, pc.answers, pc.status, pc.status_meta, pc.score, pc.note,
             extract(epoch from pc.checked_at)::bigint * 1000 as checked_at,
             extract(epoch from pc.created_at)::bigint * 1000 as created_at
      FROM pretrade_checks pc
      LEFT JOIN instruments i ON pc.instrument_id = i.id
      LEFT JOIN pretrade_templates pt ON pc.template_id = pt.id
      WHERE pc.user_id = ${userId}
      ORDER BY pc.created_at DESC
    `
    return rows
  })

  // ── 创建检查记录 ──
  app.post<{
    Body: {
      template_id: string
      instrument_id?: string
      template?: unknown
      answers?: unknown
      status?: string
      status_meta?: Record<string, unknown>
      score?: number
      note?: string
      checked_at?: number
    }
  }>('/pretrade/checks', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const { template_id, instrument_id, template, answers, status, status_meta, score, note, checked_at } = request.body

    if (!template_id) {
      return reply.status(400).send({ error: 'template_id 为必填字段' })
    }

    const finalStatus = status && VALID_STATUS.includes(status as typeof VALID_STATUS[number])
      ? status : 'failed'

    const id = `pchk_${crypto.randomUUID()}`
    const checkedAt = checked_at != null
      ? new Date(checked_at).toISOString()
      : new Date().toISOString()

    // 如果未传入 template 快照，自动从 pretrade_templates 填充
    let finalTemplate = template
    if (!finalTemplate) {
      const tplRows = await sql<{ items: unknown; status: unknown; name: string }[]>`
        SELECT items, status, name FROM pretrade_templates WHERE id = ${template_id}
      `
      finalTemplate = tplRows.length > 0 ? tplRows[0] : {}
    }
    // ponytail: 仅自动填充 items/status，完整快照由上层传入

    const rows = await sql<CheckRow[]>`
      INSERT INTO pretrade_checks (id, template_id, instrument_id, template, answers, status, status_meta, score, note, checked_at, user_id)
      VALUES (${id}, ${template_id}, ${instrument_id ?? null},
              ${sql.json(finalTemplate)}, ${sql.json(answers ?? {})},
              ${finalStatus}, ${status_meta != null ? sql.json(status_meta) : sql`NULL`}, ${score ?? null},
              ${note?.trim() ?? null}, ${checkedAt}::timestamptz, ${userId})
      RETURNING id, template_id,
                COALESCE((SELECT name FROM pretrade_templates WHERE id = pretrade_checks.template_id), '') as template_name,
                instrument_id,
                COALESCE((SELECT name FROM instruments WHERE id = pretrade_checks.instrument_id), '') as instrument_name,
                template, answers, status, status_meta, score, note,
                extract(epoch from checked_at)::bigint * 1000 as checked_at,
                extract(epoch from created_at)::bigint * 1000 as created_at
    `
    return reply.status(201).send(rows[0])
  })

  // ── 检查记录详情 ──
  app.get<{ Params: { id: string } }>('/pretrade/checks/:id', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const rows = await sql<CheckRow[]>`
      SELECT pc.id, pc.template_id, pc.user_id,
             COALESCE(pt.name, '') as template_name,
             pc.instrument_id,
             COALESCE(i.name, '') as instrument_name,
             pc.template, pc.answers, pc.status, pc.status_meta, pc.score, pc.note,
             extract(epoch from pc.checked_at)::bigint * 1000 as checked_at,
             extract(epoch from pc.created_at)::bigint * 1000 as created_at
      FROM pretrade_checks pc
      LEFT JOIN instruments i ON pc.instrument_id = i.id
      LEFT JOIN pretrade_templates pt ON pc.template_id = pt.id
      WHERE pc.id = ${request.params.id}
    `
    if (rows.length === 0) return reply.status(404).send({ error: '检查记录不存在' })
    if (rows[0].user_id !== userId) return reply.status(403).send({ error: '无权访问该检查记录' })
    return rows[0]
  })

  // ── 更新检查记录 ──
  app.put<{
    Params: { id: string }
    Body: {
      status?: string
      status_meta?: Record<string, unknown> | null
      answers?: unknown
      score?: number | null
      note?: string
      checked_at?: number
    }
  }>('/pretrade/checks/:id', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const existing = await sql`SELECT id, user_id FROM pretrade_checks WHERE id = ${request.params.id}`
    if (existing.length === 0) return reply.status(404).send({ error: '检查记录不存在' })
    if (existing[0].user_id !== userId) return reply.status(403).send({ error: '无权访问该检查记录' })

    const { status, status_meta, answers, score, note, checked_at } = request.body

    const rows = await sql<CheckRow[]>`
      UPDATE pretrade_checks SET
        status     = CASE WHEN ${status != null} AND ${status} IN (${VALID_STATUS[0]}, ${VALID_STATUS[1]}, ${VALID_STATUS[2]})
                      THEN ${status} ELSE status END,
        status_meta = CASE WHEN ${status_meta !== undefined} THEN ${status_meta != null ? sql.json(status_meta) : sql`NULL`} ELSE status_meta END,
        answers    = CASE WHEN ${answers !== undefined} THEN ${sql.json(answers ?? {})} ELSE answers END,
        score      = CASE WHEN ${score !== undefined} THEN ${score} ELSE score END,
        note       = COALESCE(${note?.trim() ?? null}, note),
        checked_at = CASE WHEN ${checked_at != null} THEN ${new Date(checked_at as number).toISOString()}::timestamptz ELSE checked_at END
      WHERE id = ${request.params.id}
      RETURNING id, template_id,
                COALESCE((SELECT name FROM pretrade_templates WHERE id = pretrade_checks.template_id), '') as template_name,
                instrument_id,
                COALESCE((SELECT name FROM instruments WHERE id = pretrade_checks.instrument_id), '') as instrument_name,
                template, answers, status, status_meta, score, note,
                extract(epoch from checked_at)::bigint * 1000 as checked_at,
                extract(epoch from created_at)::bigint * 1000 as created_at
    `
    return rows[0]
  })

  // ── 删除检查记录 ──
  app.delete<{ Params: { id: string } }>('/pretrade/checks/:id', { preHandler: requireAuth }, async (request, reply) => {
    const userId = request.user!.userId
    const existing = await sql`SELECT id, user_id FROM pretrade_checks WHERE id = ${request.params.id}`
    if (existing.length === 0) return reply.status(404).send({ error: '检查记录不存在' })
    if (existing[0].user_id !== userId) return reply.status(403).send({ error: '无权访问该检查记录' })

    await sql`DELETE FROM pretrade_checks WHERE id = ${request.params.id}`
    return reply.status(204).send()
  })

  // ── 标的搜索 ──
  app.get<{ Querystring: { q?: string } }>('/instruments/search', async (request, reply) => {
    const q = (request.query.q || '').trim()
    if (!q) return reply.status(400).send({ error: '搜索关键词不能为空' })
    const rows = await sql`
      SELECT id, exchange, symbol, name, market_type, instrument_type
      FROM instruments
      WHERE name ILIKE ${'%' + q + '%'} OR symbol ILIKE ${'%' + q + '%'}
      ORDER BY name ASC NULLS LAST, symbol ASC
      LIMIT 20
    `
    return rows
  })
}
