import type { FastifyInstance } from 'fastify'
import { performScan } from './scanner-service'
import type { ScanRequest } from './types'

/**
 * 注册 Scanner 路由到 Fastify 实例。
 *
 * 提供 POST /scan 端点，委托 Strategy Runner 执行扫描。
 */
export async function registerScannerRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: ScanRequest }>('/scan', async (request, reply) => {
    const { symbols, interval, from, to, rules } = request.body

    if (!symbols?.length || typeof from !== 'number' || typeof to !== 'number' || !interval || !rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: symbols, interval, from, to, rules' })
    }

    try {
      const result = await performScan(undefined, { symbols, interval, from, to, rules })
      return reply.send(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : '扫描执行失败'
      return reply.status(500).send({ error: message })
    }
  })
}
