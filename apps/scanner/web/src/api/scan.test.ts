import { describe, it, expect, vi } from 'vitest'
import { fetchRules, scanAll, scanAllStream } from './scan'
import type { MatchedSymbol } from '../types'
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

describe('scanAllStream', () => {
  it('转发 progress 事件', async () => {
    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const onComplete = vi.fn()
    const onError = vi.fn()

    const sseBody = [
      'event: progress',
      'data: {"scanned":1,"total":2,"matched":0,"percent":50}',
      '',
      'event: progress',
      'data: {"scanned":2,"total":2,"matched":1,"percent":100}',
      '',
      'event: complete',
      'data: {"matched":1}',
      '',
    ].join('\n')

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sseBody))
          controller.close()
        },
      }),
    })

    await scanAllStream({ source: 'test', ruleType: 'rsi' }, {
      onProgress, onMatched, onComplete, onError,
    })

    expect(onProgress).toHaveBeenCalledTimes(2)
    expect(onProgress).toHaveBeenNthCalledWith(1, { scanned: 1, total: 2, matched: 0, percent: 50 })
    expect(onProgress).toHaveBeenNthCalledWith(2, { scanned: 2, total: 2, matched: 1, percent: 100 })
    expect(onComplete).toHaveBeenCalledOnce()
    expect(onComplete).toHaveBeenCalledWith({ matched: 1 })
    expect(onMatched).not.toHaveBeenCalled()
    expect(onError).not.toHaveBeenCalled()
  })

  it('转发 matched 事件', async () => {
    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const onComplete = vi.fn()
    const onError = vi.fn()

    const sseBody = [
      'event: progress',
      'data: {"scanned":1,"total":1,"matched":1,"percent":100}',
      '',
      'event: matched',
      'data: {"symbol":"TEST:A","name":"TEST:A","interval":"1d","evidence":{"rsi":"触发信号"}}',
      '',
      'event: complete',
      'data: {"matched":1}',
      '',
    ].join('\n')

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sseBody))
          controller.close()
        },
      }),
    })

    await scanAllStream({ source: 'test', ruleType: 'rsi' }, {
      onProgress, onMatched, onComplete, onError,
    })

    expect(onMatched).toHaveBeenCalledTimes(1)
    expect(onMatched).toHaveBeenCalledWith(
      expect.objectContaining({ symbol: 'TEST:A' }),
    )
  })

  it('转发 error 事件', async () => {
    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const onComplete = vi.fn()
    const onError = vi.fn()

    const sseBody = [
      'event: error',
      'data: {"message":"数据源连接失败"}',
      '',
    ].join('\n')

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sseBody))
          controller.close()
        },
      }),
    })

    await scanAllStream({ source: 'test', ruleType: 'rsi' }, {
      onProgress, onMatched, onComplete, onError,
    })

    expect(onError).toHaveBeenCalledOnce()
    expect(onError).toHaveBeenCalledWith('数据源连接失败')
  })

  it('网络错误时调用 onError', async () => {
    const onError = vi.fn()

    globalThis.fetch = vi.fn().mockRejectedValue(new Error('网络错误'))

    await scanAllStream({ source: 'test', ruleType: 'rsi' }, {
      onProgress: vi.fn(), onMatched: vi.fn(), onComplete: vi.fn(), onError,
    })

    expect(onError).toHaveBeenCalledOnce()
  })

  it('HTTP 错误时调用 onError', async () => {
    const onError = vi.fn()

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve('服务器错误'),
    })

    await scanAllStream({ source: 'test', ruleType: 'rsi' }, {
      onProgress: vi.fn(), onMatched: vi.fn(), onComplete: vi.fn(), onError,
    })

    expect(onError).toHaveBeenCalledWith('服务器错误')
  })
})
