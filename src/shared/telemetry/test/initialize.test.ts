import { describe, it, expect, vi, beforeEach } from 'vitest'

// 每次测试前重置模块状态
beforeEach(() => {
  vi.resetModules()
})

describe('initialize', () => {
  it('应初始化成功', async () => {
    const { initialize, isInitialized } = await import('../src/initialize')
    initialize({ serviceName: 'test-service' })
    expect(isInitialized()).toBe(true)
  })

  it('重复初始化幂等', async () => {
    const { initialize, isInitialized } = await import('../src/initialize')
    initialize({ serviceName: 'svc' })
    initialize({ serviceName: 'svc' }) // 不应抛异常
    expect(isInitialized()).toBe(true)
  })
})
