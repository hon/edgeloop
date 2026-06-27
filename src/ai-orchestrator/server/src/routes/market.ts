import type { FastifyInstance } from 'fastify'
import { isPgWriter, getPgSql } from '../db'

/**
 * 将数据库查询错误格式化为用户可见的错误信息。
 *
 * postgres.js 在连接失败时可能抛出 message 为空的错误对象，
 * 需要检查 Node.js 错误码（如 ECONNREFUSED）来生成有意义的错误提示。
 *
 * @param error - 捕获的异常对象
 * @returns 可读的错误信息字符串
 */
function formatDbError(error: unknown): string {
  const err = error as NodeJS.ErrnoException
  if (err.code === 'ECONNREFUSED') {
    return `无法连接 PostgreSQL (${err.address}:${err.port})，请检查容器是否已启动`
  }
  if (err.code === 'ENOTFOUND') {
    return `无法解析 PostgreSQL 主机地址 (${err.hostname})`
  }
  if (err.message?.trim()) {
    return err.message
  }
  return '数据库连接或查询异常，请检查 PostgreSQL 是否正常运行'
}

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

    if (!isPgWriter()) {
      return reply.status(503).send({ error: '数据库未初始化或类型不匹配' })
    }

    const sql = getPgSql()
    if (!sql) {
      return reply.status(503).send({ error: '数据库连接不可用' })
    }

    try {

      const results: Array<{ exchange: string; symbol: string }> = []

      // crypto 数据源：source 作为 exchange 过滤
      // postgres.js 模板标签函数 — 首次调用时可能不带参数，TypeScript 视为 [T] 而非 string[]
      const crypto = await sql`SELECT DISTINCT exchange, symbol FROM kline_crypto WHERE exchange = ${source}`
      for (const r of crypto as Array<{ exchange: string; symbol: string }>) {
        results.push({ exchange: r.exchange, symbol: r.symbol })
      }

      // A 股数据源：source 作为 data_source 过滤，JOIN stock_info 获取名称
      const aStock = await sql`
        SELECT k.instrument_id, s.stock_name
        FROM kline_a k
        LEFT JOIN stock_info s ON k.instrument_id = s.instrument_id AND k.data_source = s.data_source
        WHERE k.data_source = ${source}
        GROUP BY k.instrument_id, s.stock_name
      `
      for (const r of aStock as Array<{ instrument_id: string; stock_name: string | null }>) {
        results.push({ exchange: source, symbol: r.instrument_id, name: r.stock_name ?? r.instrument_id })
      }

      return reply.send({ symbols: results })
    } catch (error) {
      const message = formatDbError(error)
      return reply.status(500).send({ error: `数据库查询失败: ${message}` })
    }
  })
}
