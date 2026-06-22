import type { FastifyInstance } from 'fastify'
import { getDb } from '../index'

/**
 * 注册市场数据查询路由到编排层 Fastify 实例。
 *
 * - GET /api/v1/market/symbols?source=<string>
 *
 * @param app - Fastify 实例
 */
export async function registerMarketRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { source?: string } }>('/api/v1/market/symbols', async (request, reply) => {
    const { source } = request.query

    if (!source) {
      return reply.status(400).send({ error: '缺少必填参数: source' })
    }

    const db = getDb()
    if (!db) {
      return reply.status(503).send({ error: '数据库未初始化' })
    }

    try {
      // biome-ignore lint/suspicious/noExplicitAny: PgWriter.getSql 返回 postgres.js sql 模板标签函数
      const sql = (db as any).getSql?.() ?? (db as any).sql
      if (!sql) {
        return reply.status(503).send({ error: '数据库连接不可用' })
      }

      const results: Array<{ exchange: string; symbol: string }> = []

      // crypto 数据源：source 作为 exchange 过滤
      // postgres.js 模板标签函数 — 首次调用时可能不带参数，TypeScript 视为 [T] 而非 string[]
      const crypto = await sql`SELECT DISTINCT exchange, symbol FROM kline_crypto WHERE exchange = ${source}`
      for (const r of crypto as Array<{ exchange: string; symbol: string }>) {
        results.push({ exchange: r.exchange, symbol: r.symbol })
      }

      // A 股数据源：source 作为 data_source 过滤
      const aStock = await sql`SELECT DISTINCT instrument_id FROM kline_a WHERE data_source = ${source}`
      for (const r of aStock as Array<{ instrument_id: string }>) {
        results.push({ exchange: source, symbol: r.instrument_id })
      }

      return reply.send({ symbols: results })
    } catch (error) {
      const message = error instanceof Error ? error.message : '查询失败'
      return reply.status(500).send({ error: `数据库查询失败: ${message}` })
    }
  })
}
