import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import { registerScannerMetadataRoutes } from './scanner-metadata-routes'
import './rules'

describe('GET /api/rules', () => {
  it('should return list of registered rules with id, name, description', async () => {
    const app = Fastify()
    await registerScannerMetadataRoutes(app)
    await app.ready()

    const res = await app.inject({ method: 'GET', url: '/api/rules' })
    expect(res.statusCode).toBe(200)

    const body = JSON.parse(res.body)
    expect(Array.isArray(body)).toBe(true)
    expect(body.length).toBeGreaterThan(0)

    const rule = body[0]
    expect(rule).toHaveProperty('id')
    expect(rule).toHaveProperty('name')
    expect(rule).toHaveProperty('description')
  })
})
