import Fastify from 'fastify'
import { registry, createSource } from '@hon/trading-agents/market-data'
import { registerScannerRoutes } from './scanner-routes'
import './rules'

const PORT = Number(process.env.PORT) || 3000
const HOST = process.env.HOST || '0.0.0.0'

async function main() {
  const app = Fastify({ logger: true })

  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  app.log.info('Scanner service started (no data source connected)')
  app.log.info('Use registry.create() and registerScannerRoutes() to configure')

  try {
    await app.listen({ port: PORT, host: HOST })
    app.log.info(`Scanner service listening on ${HOST}:${PORT}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

main()
