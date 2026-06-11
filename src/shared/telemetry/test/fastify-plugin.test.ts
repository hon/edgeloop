import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import Fastify from 'fastify'
import client from 'prom-client'
import { setupTelemetry } from '../src/fastify-plugin'
import { initialize } from '../src/initialize'

describe('setupTelemetry', () => {
  const app = Fastify()

  beforeAll(async () => {
    client.register.clear()
    initialize({ serviceName: 'test' })

    // 在根层级注册遥测钩子
    setupTelemetry(app)

    // 路由可以在任意子封装中注册，均受遥测覆盖
    app.register(async (fastify) => {
      fastify.get('/test', async () => ({ ok: true }))
      fastify.get('/error', async () => {
        throw new Error('test error')
      })
    })

    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  it('GET /metrics 返回 Prometheus 格式指标', async () => {
    const res = await app.inject({ method: 'GET', url: '/metrics' })
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('text/plain')
  })

  it('请求后 http_requests_total 存在并包含 x-trace-id 头', async () => {
    const res = await app.inject({ method: 'GET', url: '/test' })
    // 响应头包含 x-trace-id
    expect(res.headers['x-trace-id']).toMatch(/^[0-9a-f]{32}$/)

    // 读取 /metrics 检查指标已收集
    const metricsRes = await app.inject({ method: 'GET', url: '/metrics' })
    expect(metricsRes.body).toContain('http_requests_total')
    expect(metricsRes.body).toContain('method="GET"')
  })

  it('错误请求仍记录指标并包含 x-trace-id', async () => {
    const res = await app.inject({ method: 'GET', url: '/error' })
    // Fastify inject 在错误时仍返回响应
    expect(res.headers['x-trace-id']).toMatch(/^[0-9a-f]{32}$/)

    const metricsRes = await app.inject({ method: 'GET', url: '/metrics' })
    // 确认 /error 也被计量（status="500"）
    expect(metricsRes.body).toContain('http_requests_total')
    expect(metricsRes.body).toContain('status="500"')
  })
})
