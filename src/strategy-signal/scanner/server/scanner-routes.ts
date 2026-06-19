import type { LocalDataStore, PgDataStore } from '@hon/trading-agents/market-data'
import type { FastifyInstance } from 'fastify'
import { performScan } from './scanner-service'
import type { ScanRequest } from './types'

/** Scanner 可用的数据存储类型 */
type DataStore = LocalDataStore | PgDataStore

/**
 * 注册 Scanner 路由到 Fastify 实例。
 *
 * 提供 POST /scan（单个交易对扫描）和 POST /scan/batch（批量扫描）。
 *
 * @param app - Fastify 实例
 * @param store - 可选，数据存储实例
 */
export async function registerScannerRoutes(
  app: FastifyInstance,
  store?: DataStore,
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
    if (!store) {
      return reply.status(503).send({ error: '数据存储未初始化' })
    }

    const { symbols, interval, from, to, rules } = request.body

    if (!symbols?.length || typeof from !== 'number' || typeof to !== 'number' || !interval || !rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: symbols, interval, from, to, rules' })
    }

    try {
      const result = await performScan(store, { symbols, interval, from, to, rules })
      return reply.send(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : '扫描执行失败'
      return reply.status(500).send({ error: message })
    }
  })
}
