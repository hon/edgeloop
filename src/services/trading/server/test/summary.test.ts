import { describe, it, expect } from 'vitest'

describe('summary 模块', () => {
  it('模块可导入且默认导出为 Fastify 插件函数', async () => {
    const mod = await import('../summary')
    expect(typeof mod.default).toBe('function')
  })
})
