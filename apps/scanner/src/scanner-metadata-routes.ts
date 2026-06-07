import type { FastifyInstance } from 'fastify'
import { ruleRegistry } from './rules'

/**
 * 注册规则元数据路由到 Fastify 实例。
 *
 * @param app - Fastify 实例
 */
export async function registerScannerMetadataRoutes(app: FastifyInstance): Promise<void> {
  /**
   * 返回所有已注册规则的元数据列表。
   *
   * GET /api/rules
   *
   * @returns 规则元数据数组，每项包含 id、name、description
   */
  app.get('/api/rules', async () => {
    const rules = Array.from(ruleRegistry.values())
    return rules.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
    }))
  })
}
