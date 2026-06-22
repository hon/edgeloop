import type { FastifyInstance } from 'fastify'

const RUNNER_URL = process.env.RUNNER_URL || 'http://localhost:3001'

/**
 * 注册规则元数据路由到 Fastify 实例。
 *
 * 代理 Strategy Runner 的规则注册表，Scanner 不持有本地规则。
 */
export async function registerScannerMetadataRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/rules', async (_req, reply) => {
    try {
      const res = await fetch(`${RUNNER_URL}/api/rules`)
      if (!res.ok) {
        reply.code(502)
        return { error: `Runner returned ${res.status}` }
      }
      return res.json()
    } catch (err) {
      reply.code(503)
      return { error: 'Scanning service temporarily unavailable', detail: (err as Error).message }
    }
  })
}
