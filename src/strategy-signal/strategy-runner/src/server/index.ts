import { config } from 'dotenv'
config({ path: '../../../../.env' })
import Fastify from 'fastify'
import { PgDataStore } from '@hon/edgeloop/market-data'
import { initialize, setupTelemetry } from '@hon/edgeloop/telemetry'
import { registerBuiltinIndicators } from '../indicators'
import { registerBuiltinRules } from '../rules'
import { RunnerService } from './runner-service'
import { createLifecycle } from '../core/lifecycle'
import { createSymbolManager } from '../core/symbol-manager'
import { createEventBus } from '../core/event-bus'
import { createOutputEmitter } from '../output/emitter'
import { registerRunnerRoutes } from './runner-routes'
import { registerOneShotRoutes } from './one-shot-routes'

const PORT = Number(process.env.STRATEGY_RUNNER_PORT) || 3001
const HOST = process.env.HOST || '0.0.0.0'

export async function main() {
  initialize({ serviceName: 'strategy-runner', systemMetrics: false })

  registerBuiltinIndicators()
  registerBuiltinRules()

  const lifecycle = createLifecycle()
  const symbolManager = createSymbolManager()
  const eventBus = createEventBus()
  const emitter = createOutputEmitter()

  const runner = new RunnerService({ lifecycle, symbolManager, eventBus, emitter })

  const app = Fastify({ logger: true })
  setupTelemetry(app)

  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  const pgUrl = process.env.DATABASE_URL || 'postgres://ta:ta_dev@localhost:5432/edgeloop'
  let store: PgDataStore | undefined
  try {
    store = new PgDataStore(pgUrl)
  } catch (e) {
    app.log.warn('PgDataStore 连接失败')
  }

  await registerRunnerRoutes(app, runner, store)
  await registerOneShotRoutes(app, store!)

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Strategy Runner listening on ${HOST}:${PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
