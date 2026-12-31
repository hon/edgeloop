import { config } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const scriptDir = typeof __dirname !== 'undefined'
  ? __dirname
  : path.dirname(fileURLToPath(import.meta.url))
config({ path: path.resolve(scriptDir, '../../../../../.env') })
import Fastify from 'fastify'
import { DataStore } from '@hon/edgeloop-market-data'
import { initialize, setupTelemetry } from '@hon/edgeloop-telemetry'
import { registerBuiltinIndicators } from '../indicators'
import { registerBuiltinRules } from '../rules'
import { registerCryptoRules } from '../rules/custom/crypto'
import { RunnerService } from './runner-service'
import { createLifecycle } from '../core/lifecycle'
import { createSymbolManager } from '../core/symbol-manager'
import { createEventBus } from '../core/event-bus'
import { createOutputEmitter } from '../output/emitter'
import { registerRunnerRoutes } from './runner-routes'
import { registerOneShotRoutes } from './one-shot-routes'
import { registerDebugRoutes } from './debug-routes'

const PORT = Number(process.env.STRATEGY_RUNNER_PORT) || 3001
const HOST = process.env.HOST || '0.0.0.0'

export async function main() {
  initialize({ serviceName: 'strategy-runner', systemMetrics: false })

  registerBuiltinIndicators()
  registerBuiltinRules()
  registerCryptoRules()

  const lifecycle = createLifecycle()
  const symbolManager = createSymbolManager()
  const eventBus = createEventBus()
  const emitter = createOutputEmitter()

  const runner = new RunnerService({ lifecycle, symbolManager, eventBus, emitter })

  const app = Fastify({ logger: true })
  setupTelemetry(app)

  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  const pgUrl = process.env.DATABASE_URL
  let store: DataStore | undefined
  if (!pgUrl) {
    app.log.warn('未设置 DATABASE_URL，DataStore 未初始化，/api/one-shot 将不可用')
  } else {
    try {
      store = new DataStore(pgUrl)
      app.log.info(`DataStore 已连接 (${pgUrl.replace(/\/\/.*@/, '//***@')})`)
    } catch (e) {
      app.log.warn({ err: (e as Error).message }, 'DataStore 连接失败，/api/one-shot 将不可用')
    }
  }

  await registerRunnerRoutes(app, runner, store)
  if (store) {
    await registerOneShotRoutes(app, store)
    await registerDebugRoutes(app, store)
  }

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Strategy Runner listening on ${HOST}:${PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
