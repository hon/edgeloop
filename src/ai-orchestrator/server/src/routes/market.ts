import type { FastifyInstance } from 'fastify'
import { isDbWriter, getDbSql } from '../db'

/**
 * 将数据库查询错误格式化为客户端可见的通用错误信息。
 *
 * 该路由无鉴权，SHALL NOT 向客户端回传任何数据库细节（err.message、主机、端口）。
 * 原始错误由调用方以脱敏形式记录在服务端日志。
 *
 * @returns 可读的通用错误信息字符串
 */
function formatDbError(): string {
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

    if (!isDbWriter()) {
      return reply.status(503).send({ error: '数据库未初始化或类型不匹配' })
    }

    const sql = getDbSql()
    if (!sql) {
      return reply.status(503).send({ error: '数据库连接不可用' })
    }

    try {

      const results: Array<{ exchange: string; symbol: string; name?: string }> = []

      // crypto 数据源：source 作为 exchange 过滤
      // postgres.js 模板标签函数 — 首次调用时可能不带参数，TypeScript 视为 [T] 而非 string[]
      const crypto = await sql`SELECT DISTINCT exchange, symbol FROM kline_crypto WHERE exchange = ${source}`
      for (const r of crypto as unknown as Array<{ exchange: string; symbol: string }>) {
        results.push({ exchange: r.exchange, symbol: r.symbol })
      }

      // A 股：从 stock_info 获取（已按同步规则过滤，仅含真实股票）
      const aStock = await sql`
        SELECT instrument_id, stock_name FROM stock_info
        WHERE data_source = ${source}
      `
      for (const r of aStock as unknown as Array<{ instrument_id: string; stock_name: string | null }>) {
        results.push({ exchange: source, symbol: r.instrument_id, name: r.stock_name ?? r.instrument_id })
      }

      return reply.send({ symbols: results })
    } catch (error) {
      const err = error as NodeJS.ErrnoException
      console.error('[market] 数据库查询失败:', { code: err.code, message: err.message })
      return reply.status(500).send({ error: `数据库查询失败: ${formatDbError()}` })
    }
  })
}
