import { describe, it, expect } from 'vitest'
import { fetchRules, scanAll } from './scan'
import { server } from '../test/mocks/server'
import { errorHandlers } from '../test/mocks/handlers'

describe('fetchRules', () => {
  it('成功时返回规则列表', async () => {
    const rules = await fetchRules()
    expect(rules).toHaveLength(3)
    expect(rules[0]).toHaveProperty('id')
    expect(rules[0]).toHaveProperty('name')
    expect(rules[0]).toHaveProperty('description')
  })

  it('API 错误时抛出异常', async () => {
    server.use(...errorHandlers.rules500)
    await expect(fetchRules()).rejects.toThrow('请求失败: 500')
  })

  it('网络故障时抛出异常', async () => {
    server.use(...errorHandlers.networkError)
    await expect(fetchRules()).rejects.toThrow('网络错误')
  })
})

describe('scanAll', () => {
  it('发送正确请求体并返回结果', async () => {
    const result = await scanAll({ source: 'tickflow', ruleType: 'rsi' })
    expect(result.matched).toHaveLength(1)
    expect(result.matched[0].symbol).toBe('ALPACA:BTC/USD')
  })

  it('扫描结果为空时返回空列表', async () => {
    server.use(...errorHandlers.emptyScan)
    const result = await scanAll({ source: 'tickflow', ruleType: 'rsi' })
    expect(result.matched).toHaveLength(0)
  })

  it('API 错误时抛出异常', async () => {
    server.use(...errorHandlers.scan500)
    await expect(scanAll({ source: 'tickflow', ruleType: 'rsi' })).rejects.toThrow('请求失败: 500')
  })

  it('网络故障时抛出异常', async () => {
    server.use(...errorHandlers.networkError)
    await expect(scanAll({ source: 'tickflow', ruleType: 'rsi' })).rejects.toThrow('网络错误')
  })
})
