import type { FastifyInstance } from 'fastify'

const CRYPTO_SERVER_URL = process.env.CRYPTO_SERVER_URL || 'http://localhost:3002'

/**
 * 注册规则元数据路由到 Fastify 实例。
 *
 * 代理 crypto-server 的精选规则菜单（HTTP 代理，无编译期依赖）。
 * crypto-server 维护各市场专属的规则列表，Scanner 不持有本地规则。
 */
export async function registerScannerMetadataRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/rules', async (_req, reply) => {
    try {
      const res = await fetch(`${CRYPTO_SERVER_URL}/api/rules`)
      if (!res.ok) {
        reply.code(502)
        return { error: `Crypto server returned ${res.status}` }
      }
      return res.json()
    } catch (err) {
      reply.code(503)
      return { error: 'Scanning service temporarily unavailable', detail: (err as Error).message }
    }
  })
}
