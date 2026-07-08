import { describe, it, expect } from 'vitest'
import { server } from '../../test/mocks/server'
import { errorHandlers } from '../../test/mocks/handlers'
import {
  fetchTemplates,
  fetchTemplate,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  fetchChecks,
  fetchCheck,
  createCheck,
  updateCheck,
  MOCK_TEMPLATES,
  MOCK_CHECKS,
} from './pretrade-api'

describe('fetchTemplates', () => {
  it('成功时返回模版列表', async () => {
    const templates = await fetchTemplates()
    expect(templates).toHaveLength(1)
    expect(templates[0]).toHaveProperty('id')
    expect(templates[0]).toHaveProperty('name')
    expect(templates[0]).toHaveProperty('items')
  })

  it('API 错误时抛出异常', async () => {
    server.use(...errorHandlers.pretradeTemplates500)
    await expect(fetchTemplates()).rejects.toThrow('请求失败: 500')
  })
})

describe('fetchTemplate', () => {
  it('成功时返回模版详情', async () => {
    const t = await fetchTemplate('tmpl-1')
    expect(t.name).toBe('BTC 永续开仓检查')
    expect(t.items).toHaveLength(2)
  })

  it('模版不存在时抛出异常', async () => {
    await expect(fetchTemplate('notfound')).rejects.toThrow('请求失败: 404')
  })
})

describe('createTemplate', () => {
  it('发送 POST 请求并返回新模版', async () => {
    const data = { name: '新模版', description: '测试', items: [] }
    const result = await createTemplate(data)
    expect(result.id).toBe('tmpl-new')
    expect(result.name).toBe('新模版')
  })
})

describe('updateTemplate', () => {
  it('发送 PUT 请求并更新模版', async () => {
    const result = await updateTemplate('tmpl-1', { name: '改名' })
    expect(result.name).toBe('改名')
  })
})

describe('deleteTemplate', () => {
  it('发送 DELETE 请求并成功返回', async () => {
    await expect(deleteTemplate('tmpl-1')).resolves.toBeUndefined()
  })
})

describe('fetchChecks', () => {
  it('成功时返回检查记录列表', async () => {
    const checks = await fetchChecks()
    expect(checks).toHaveLength(2)
    expect(checks[0]).toHaveProperty('template')
    expect(checks[0]).toHaveProperty('status')
  })

  it('API 错误时返回 Mock 数据', async () => {
    server.use(...errorHandlers.pretradeChecks500)
    const result = await fetchChecks()
    expect(result).toEqual(MOCK_CHECKS)
    server.resetHandlers()
  })
})

describe('fetchCheck', () => {
  it('成功时返回检查记录详情', async () => {
    const chk = await fetchCheck('chk-1')
    expect(chk.status).toBe('passed')
    expect(Array.isArray(chk.answers)).toBe(true)
  })

  it('记录不存在时抛出异常', async () => {
    await expect(fetchCheck('notfound')).rejects.toThrow('请求失败: 404')
  })
})

describe('createCheck', () => {
  it('发送 POST 请求并返回新记录', async () => {
    const data = { template_id: 'tmpl-1', answers: [], status: 'pending' as const }
    const result = await createCheck(data)
    expect(result.id).toBeTruthy()
    expect(result.template_id).toBe('tmpl-1')
  })
})

describe('updateCheck', () => {
  it('发送 PUT 请求并更新记录', async () => {
    const result = await updateCheck('chk-1', { answers: [], status: 'passed', score: 90 })
    expect(result.score).toBe(90)
  })
})

describe('MOCK_TEMPLATES', () => {
  it('有正确的结构', () => {
    expect(MOCK_TEMPLATES.length).toBeGreaterThan(0)
    const t = MOCK_TEMPLATES[0]
    expect(t).toHaveProperty('id')
    expect(t).toHaveProperty('name')
    expect(t).toHaveProperty('items')
    expect(t.items[0]).toHaveProperty('type')
    expect(t.items[0]).toHaveProperty('label')
  })
})

describe('MOCK_CHECKS', () => {
  it('有正确的结构', () => {
    expect(MOCK_CHECKS.length).toBeGreaterThan(0)
    const c = MOCK_CHECKS[0]
    expect(c).toHaveProperty('template')
    expect(c).toHaveProperty('status')
    expect(Array.isArray(c.answers)).toBe(true)
    expect((c.answers as Array<{item_id: string}>)[0]).toHaveProperty('item_id')
  })
})
