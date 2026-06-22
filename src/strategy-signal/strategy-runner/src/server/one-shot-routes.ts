import type { FastifyInstance } from 'fastify'
import type { PgDataStore } from '@hon/edgeloop/market-data'
import type { OneShotRequest } from '../core/types'
import { runOneShot } from './one-shot-service'

export async function registerOneShotRoutes(app: FastifyInstance, store: PgDataStore) {
  app.post('/api/one-shot', async (req) => {
    const body = req.body as OneShotRequest
    return runOneShot(store, body)
  })
}
