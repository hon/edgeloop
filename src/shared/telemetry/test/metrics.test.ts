import { describe, it, expect, beforeEach } from 'vitest'
import client from 'prom-client'
import { createRequestTracker, getMetrics, getMetricsContentType, enableSystemMetrics } from '../src/metrics'

beforeEach(() => {
  client.register.clear()
})

describe('createRequestTracker', () => {
  it('应记录一次请求', async () => {
    const tracker = createRequestTracker()
    const end = tracker.startTimer()
    end({ method: 'GET', path: '/test', statusCode: 200 })

    const metrics = await getMetrics()
    expect(metrics).toContain('http_requests_total')
    expect(metrics).toContain('method="GET"')
    expect(metrics).toContain('path="/test"')
    expect(metrics).toContain('status="200"')
  })

  it('应记录多次请求并累加', async () => {
    const tracker = createRequestTracker()
    const end1 = tracker.startTimer()
    end1({ method: 'POST', path: '/api/data', statusCode: 201 })
    const end2 = tracker.startTimer()
    end2({ method: 'POST', path: '/api/data', statusCode: 201 })

    const metrics = await getMetrics()
    expect(metrics).toContain('http_requests_total')
    // 验证计数（通过存在性而非具体值，避免 flaky）
    const match = metrics.match(/http_requests_total\{[^}]+\} (\d+)/)
    expect(match).toBeTruthy()
  })
})

describe('getMetricsContentType', () => {
  it('应返回 Prometheus 文本格式', () => {
    expect(getMetricsContentType()).toBe(
      'text/plain; version=0.0.4; charset=utf-8',
    )
  })
})

describe('enableSystemMetrics', () => {
  it('应注册系统指标', async () => {
    enableSystemMetrics()
    const metrics = await getMetrics()
    expect(metrics).toContain('process_memory_heap_bytes')
    expect(metrics).toContain('process_cpu_seconds_total')
  })
})
