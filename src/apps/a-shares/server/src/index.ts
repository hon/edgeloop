/**
 * A-shares Server — A 股专属后端服务。
 *
 * 启动 Fastify HTTP 服务，暴露：
 * - `GET /api/rules` — A 股精选规则列表（builtin 子集）
 * - `GET /health` — 健康检查
 *
 * 启动时注册内置指标和基础规则到本地 ruleRegistry。
 *
 * @example
 * ```bash
 * pnpm --filter @hon/edgeloop/a-shares-server start
 * ```
 */
import Fastify from 'fastify'
import { registerBuiltinIndicators, registerBuiltinRules, registerCryptoRules, registerASharesRules, ruleRegistry } from '@hon/edgeloop/strategy-runner/dist/lib'

const PORT = Number(process.env.A_SHARES_SERVER_PORT) || 3004
const HOST = process.env.HOST || '0.0.0.0'

// ── A 股精选规则菜单 ──
// A 股开发者在此维护面向用户的规则列表。
// 当前仅保留经典技术指标，暂不包含 crypto 专属规则模版。
const A_SHARES_RULE_IDS = [
  'board-select',            // A 股专属：板块选择
  'limit-up',                // A 股专属：涨停检测
  'price-gain-range',        // A 股专属：涨幅区间
  'price-range',             // A 股专属：价格区间
  'rsi-oversold',
  'macd-golden-cross',
  'macd-death-cross',
  'bollinger-touch',
  'rising-structure-v2',
  'falling-structure-v2',
]

/**
 * 初始化并启动 A 股服务器。
 */
export async function main(): Promise<void> {
  // 1. 注册所有内置指标和基础规则（幂等失败则忽略）
  try { registerBuiltinIndicators() } catch {}
  try { registerBuiltinRules() } catch {}
  try { registerCryptoRules() } catch {}
  try { registerASharesRules() } catch {}

  // 2. 启动 Fastify HTTP 服务
  const app = Fastify({ logger: true })

  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // A 股规则列表：只返回 A_SHARES_RULE_IDS 中声明的规则
  app.get('/api/rules', async () => {
    return A_SHARES_RULE_IDS
      .map(id => ruleRegistry.get(id))
      .filter(Boolean)
      .map(r => ({ id: r!.id, name: r!.name, description: r!.description, type: r!.type, paramsSchema: r!.paramsSchema }))
  })

  try {
    await app.listen({ port: PORT, host: HOST })
    console.log(`[a-shares-server] listening on ${HOST}:${PORT}`)
  } catch (err) {
    console.error('[a-shares-server] failed to start:', err)
    process.exit(1)
  }
}

main()
