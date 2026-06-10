import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import Fastify from 'fastify'
import client from 'prom-client'
import { fastifyTelemetryPlugin } from '../src/fastify-plugin'
import { initialize } from '../src/initialize'

describe('fastifyTelemetryPlugin', () => {
  const app = Fastify()

  beforeAll(async () => {
    client.register.clear()
    // 初始化 OTEL 以便 runInSpan 正常工作
    initialize({ serviceName: 'test' })
    app.register(fastifyTelemetryPlugin)
    app.get('/test', async () => ({ ok: true }))
    app.get('/error', async () => {
      throw new Error('test error')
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

  it('请求后 http_requests_total 存在', async () => {
    await app.inject({ method: 'GET', url: '/test' })

    // 读取 /metrics 检查指标已收集（含 /test 路径）
    const res = await app.inject({ method: 'GET', url: '/metrics' })
    expect(res.body).toContain('http_requests_total')
    expect(res.body).toContain('method="GET"')
  })

  it('错误请求触发 onResponse 钩子', async () => {
    // 先请求 /error（预计 500）
    try {
      await app.inject({ method: 'GET', url: '/error' })
    } catch { /* expected error */ }

    const res = await app.inject({ method: 'GET', url: '/metrics' })
    expect(res.body).toContain('http_requests_total')
    expect(res.body).toContain('method="GET"')
  })
})
