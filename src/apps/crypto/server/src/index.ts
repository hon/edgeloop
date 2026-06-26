/**
 * Crypto Server — 数字货币专属后端服务。
 *
 * 启动 Fastify HTTP 服务，暴露：
 * - `GET /api/rules` — crypto 精选规则列表（builtin 子集 + 自定义规则）
 * - `POST /api/one-shot` — 一次性扫描（委托 Strategy Runner 库执行）
 * - `GET /health` — 健康检查
 *
 * 启动时注册内置指标、基础规则和 crypto 专属规则到本地 ruleRegistry，
 * 使得所有 crypto 自定义规则无需放入 builtin 即可参与扫描。
 *
 * @example
 * ```bash
 * pnpm --filter @hon/edgeloop/crypto-server start
 * ```
 */
import Fastify from 'fastify'
import { config } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// 加载根目录 .env 文件（与 strategy-runner 相同）
const scriptDir = typeof __dirname !== 'undefined'
  ? __dirname
  : path.dirname(fileURLToPath(import.meta.url))
config({ path: path.resolve(scriptDir, '../../../../../.env') })

import { registerBuiltinIndicators, registerBuiltinRules, registerRule, runOneShot, ruleRegistry } from '@hon/edgeloop/strategy-runner/dist/lib'
import { PgDataStore } from '@hon/edgeloop/market-data'
import type { OneShotRequest } from '@hon/edgeloop/strategy-runner/dist/lib'
import { oversoldBounceRule } from './rules/oversold-bounce'
import { risingStructureRule } from './rules/rising-structure'
import { fallingStructureRule } from './rules/falling-structure'

const PORT = Number(process.env.CRYPTO_SERVER_PORT) || 3002
const HOST = process.env.HOST || '0.0.0.0'

// ── Crypto 精选规则菜单 ──
// crypto 应用开发者在此维护面向用户的规则列表。
// 可以包含 builtin 规则的子集、自定义规则、以及规则模版。
const CRYPTO_RULE_IDS = [
  'rsi-oversold',
  'macd-golden-cross',
  'macd-death-cross',
  'bollinger-touch',
  'oversold-bounce',      // crypto 专属：RSI+MACD 组合模版
  'rising-structure',     // crypto 专属：HH/HL 上升结构
  'falling-structure',    // crypto 专属：LH/LL 下降结构
]

/**
 * 初始化并启动 crypto 服务器。
 *
 * 内置注册为一次性的——重复调用会因"already registered"抛出异常。
 */
export async function main(): Promise<void> {
  // 1. 注册所有内置指标和基础规则（幂等失败则忽略，因为 Runner 进程可能已注册）
  try { registerBuiltinIndicators() } catch {}
  try { registerBuiltinRules() } catch {}
  try { registerRule(oversoldBounceRule) } catch {}
  try { registerRule(risingStructureRule) } catch {}
  try { registerRule(fallingStructureRule) } catch {}

  // 2. 启动 Fastify HTTP 服务
  const app = Fastify({ logger: true })

  // 3. 初始化 PgDataStore（用于 one-shot 扫描）
  const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
  let store: PgDataStore | undefined
  try {
    store = new PgDataStore(pgUrl)
    app.log.info(`PgDataStore 已连接 (${pgUrl.replace(/\/\/.*@/, '//***@')})`)
  } catch (e) {
    app.log.warn({ err: (e as Error).message }, 'PgDataStore 连接失败，/api/one-shot 将不可用')
  }

  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // crypto 规则列表：只返回 CRYPTO_RULE_IDS 中声明的规则
  app.get('/api/rules', async () => {
    return CRYPTO_RULE_IDS
      .map(id => ruleRegistry.get(id))
      .filter(Boolean)
      .map(r => ({ id: r!.id, name: r!.name, description: r!.description, type: r!.type }))
  })

  // one-shot 扫描：使用本地 ruleRegistry（含 crypto 自定义规则）执行扫描
  if (store) {
    app.post('/api/one-shot', async (req) => {
      const body = req.body as OneShotRequest
      return runOneShot(store!, body)
    })
  }

  try {
    await app.listen({ port: PORT, host: HOST })
    console.log(`[crypto-server] listening on ${HOST}:${PORT}`)
  } catch (err) {
    console.error('[crypto-server] failed to start:', err)
    process.exit(1)
  }
}

main()
