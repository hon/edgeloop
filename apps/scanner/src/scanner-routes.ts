import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { FastifyInstance } from 'fastify'
import { performScan } from './scanner-service'
import type { ScanRequest } from './types'

/**
 * 注册扫描器路由到 Fastify 实例。
 *
 * @param app - Fastify 实例
 * @param plugin - 已连接的数据源插件
 */
export async function registerScannerRoutes(
  app: FastifyInstance,
  plugin: DataSourcePlugin,
): Promise<void> {
  /**
   * 执行扫描。
   *
   * POST /scan
   *
   * @body {ScanRequest} - 扫描条件
   * @returns 匹配的标的列表
   */
  app.post<{ Body: ScanRequest }>('/scan', async (request, reply) => {
    const { symbols, interval, from, to, rules } = request.body

    if (!symbols?.length || !interval || !from || !to || !rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: symbols, interval, from, to, rules' })
    }

    try {
      const result = await performScan(plugin, { symbols, interval, from, to, rules })
      return reply.send(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : '扫描执行失败'
      return reply.status(500).send({ error: message })
    }
  })
}
