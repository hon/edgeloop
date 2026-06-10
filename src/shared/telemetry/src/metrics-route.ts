import type { FastifyInstance } from 'fastify'
import { getMetrics, getMetricsContentType } from './metrics'

/**
 * 在 Fastify 实例上注册 GET /metrics 路由（Prometheus 拉取端点）
 * @param fastify - Fastify 实例
 */
export function registerMetricsRoute(fastify: FastifyInstance): void {
  fastify.get('/metrics', async (_request, reply) => {
    reply.header('Content-Type', getMetricsContentType())
    return getMetrics()
  })
}
