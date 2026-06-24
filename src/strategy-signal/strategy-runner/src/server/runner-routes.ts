import type { FastifyInstance } from 'fastify'
import type { RunnerService } from './runner-service'
import type { PgDataStore } from '@hon/edgeloop/market-data'
import { ruleRegistry } from '../rules/registry'

export async function registerRunnerRoutes(app: FastifyInstance, runner: RunnerService, _store?: PgDataStore) {
  // 规则元数据
  app.get('/api/rules', async () => {
    return [...ruleRegistry.entries()].map(([id, r]) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      type: r.type,
    }))
  })
  app.post('/api/strategies', async (req, reply) => {
    const body = req.body as any
    runner.registerStrategy(body)
    reply.code(201)
    return { status: 'registered', id: body.id }
  })

  app.post('/api/strategies/:id/attach', async (req, reply) => {
    const { id } = req.params as any
    const { symbols } = req.body as any
    runner.attach(id, symbols)
    return { status: 'attached', symbols: runner.getSymbols(id) }
  })

  app.post('/api/strategies/:id/activate', async (req, reply) => {
    const { id } = req.params as any
    await runner.activate(id)
    return { status: runner.getStatus(id) }
  })

  app.post('/api/strategies/:id/pause', async (req, reply) => {
    const { id } = req.params as any
    await runner.pause(id)
    return { status: runner.getStatus(id) }
  })

  app.post('/api/strategies/:id/resume', async (req, reply) => {
    const { id } = req.params as any
    await runner.resume(id)
    return { status: runner.getStatus(id) }
  })

  app.post('/api/strategies/:id/stop', async (req, reply) => {
    const { id } = req.params as any
    await runner.stop(id)
    return { status: runner.getStatus(id) }
  })

  app.get('/api/strategies/:id', async (req) => {
    return { status: runner.getStatus((req.params as any).id) }
  })

  app.get('/api/strategies', async () => {
    return runner.listStrategies().map(s => ({
      id: s.id,
      name: s.name,
      status: runner.getStatus(s.id),
    }))
  })
}
