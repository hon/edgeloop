import { describe, it, expect, vi, afterEach } from 'vitest'
import { fetchRules, scanAll, scanAllStream, withRetry, isRetryable, sleep } from './scan'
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

  it('网络故障时重试耗尽后抛出异常', async () => {
    server.use(...errorHandlers.networkError)
    await expect(fetchRules()).rejects.toThrow()
  })
})

describe('scanAll', () => {
  it('发送正确请求体并返回结果', async () => {
    const result = await scanAll({ source: 'tickflow', ruleTypes: ['rsi'] })
    expect(result.matched).toHaveLength(1)
    expect(result.matched[0].symbol).toBe('ALPACA:BTC/USD')
  })

  it('扫描结果为空时返回空列表', async () => {
    server.use(...errorHandlers.emptyScan)
    const result = await scanAll({ source: 'tickflow', ruleTypes: ['rsi'] })
    expect(result.matched).toHaveLength(0)
  })

  it('API 错误时抛出异常', async () => {
    server.use(...errorHandlers.scan500)
    await expect(scanAll({ source: 'tickflow', ruleTypes: ['rsi'] })).rejects.toThrow('请求失败: 500')
  })

  it('网络故障时重试耗尽后抛出异常', async () => {
    server.use(...errorHandlers.networkError)
    await expect(scanAll({ source: 'tickflow', ruleTypes: ['rsi'] })).rejects.toThrow()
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

    await scanAllStream({ source: 'test', ruleTypes: ['rsi'], ruleParams: {} }, {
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
      'data: {"symbol":"TEST:A","name":"TEST:A","interval":"1D","evidence":{"rsi":"触发信号"}}',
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

    await scanAllStream({ source: 'test', ruleTypes: ['rsi'], ruleParams: {} }, {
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

    await scanAllStream({ source: 'test', ruleTypes: ['rsi'], ruleParams: {} }, {
      onProgress, onMatched, onComplete, onError,
    })

    expect(onError).toHaveBeenCalledOnce()
    expect(onError).toHaveBeenCalledWith('数据源连接失败')
  })

  it('网络错误时调用 onError', async () => {
    const onError = vi.fn()

    globalThis.fetch = vi.fn().mockRejectedValue(new Error('网络错误'))

    await scanAllStream({ source: 'test', ruleTypes: ['rsi'], ruleParams: {} }, {
      onProgress: vi.fn(), onMatched: vi.fn(), onComplete: vi.fn(), onError,
    })

    expect(onError).toHaveBeenCalledOnce()
  })

  it('HTTP 连接阶段 5xx 自动重试后成功', async () => {
    const onProgress = vi.fn()
    const onComplete = vi.fn()
    const onError = vi.fn()

    const fn = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce({
        ok: true,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(
              'event: complete\ndata: {"matched":0}\n\n'
            ))
            controller.close()
          },
        }),
      })
    vi.stubGlobal('fetch', fn)

    await scanAllStream({ source: 'test', ruleTypes: ['rsi'], ruleParams: {} }, {
      onProgress, onMatched: vi.fn(), onComplete, onError,
    })

    expect(fn).toHaveBeenCalledTimes(2)
    expect(onComplete).toHaveBeenCalledOnce()
    expect(onError).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('HTTP 错误时调用 onError', async () => {
    const onError = vi.fn()

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve('服务器错误'),
    })

    await scanAllStream({ source: 'test', ruleTypes: ['rsi'], ruleParams: {} }, {
      onProgress: vi.fn(), onMatched: vi.fn(), onComplete: vi.fn(), onError,
    })

    expect(onError).toHaveBeenCalledWith('服务器错误')
  })
})

describe('withRetry', () => {
  it('首次调用成功时返回结果', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    const result = await withRetry(fn)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('可重试错误后重试成功', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('网络错误'), { status: 502 }))
      .mockResolvedValueOnce('ok')
    const result = await withRetry(fn)
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('不可重试错误（4xx）不重试，直接抛出', async () => {
    const fn = vi.fn().mockRejectedValue(Object.assign(new Error('请求失败'), { status: 400 }))
    await expect(withRetry(fn)).rejects.toThrow('请求失败')
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('TypeError 可重试耗尽后抛出', async () => {
    const fn = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    await expect(withRetry(fn, { maxRetries: 1 })).rejects.toThrow()
    expect(fn).toHaveBeenCalledTimes(2) // 首次 + 1 次重试
  })

  it('可配置 maxRetries', async () => {
    const fn = vi.fn().mockRejectedValue(Object.assign(new Error('错'), { status: 500 }))
    await expect(withRetry(fn, { maxRetries: 3, baseDelay: 50 })).rejects.toThrow()
    expect(fn).toHaveBeenCalledTimes(4) // 首次 + 3 次重试
  })

  it('延迟时间随重试次数递增', async () => {
    const fn = vi.fn().mockRejectedValue(Object.assign(new Error('错'), { status: 500 }))
    const start = Date.now()
    await expect(withRetry(fn, { maxRetries: 2, baseDelay: 50 })).rejects.toThrow()
    const elapsed = Date.now() - start
    // 50 + 100 = 150ms 最少延迟
    expect(elapsed).toBeGreaterThanOrEqual(140)
  })
})

describe('sleep', () => {
  it('至少等待指定毫秒数', async () => {
    const start = Date.now()
    await sleep(50)
    const elapsed = Date.now() - start
    expect(elapsed).toBeGreaterThanOrEqual(45)
  })
})

describe('isRetryable', () => {
  it('TypeError 可重试', () => {
    expect(isRetryable(new TypeError('网络错误'))).toBe(true)
  })

  it('HTTP 5xx 可重试', () => {
    expect(isRetryable(Object.assign(new Error('服务器错误'), { status: 502 }))).toBe(true)
    expect(isRetryable(Object.assign(new Error('服务器错误'), { status: 503 }))).toBe(true)
  })

  it('HTTP 4xx 不可重试', () => {
    expect(isRetryable(Object.assign(new Error('客户端错误'), { status: 400 }))).toBe(false)
    expect(isRetryable(Object.assign(new Error('未找到'), { status: 404 }))).toBe(false)
  })

  it('普通 Error 不可重试', () => {
    expect(isRetryable(new Error('unknown'))).toBe(false)
  })
})

describe('handleFetch retry integration', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('网络错误自动重试后成功', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'a', name: 'A', description: 'desc' }]), { status: 200 }))
    vi.stubGlobal('fetch', fn)

    const rules = await fetchRules()
    expect(rules).toHaveLength(1)
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('5xx 自动重试后成功', async () => {
    const fn = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'a', name: 'A', description: 'desc' }]), { status: 200 }))
    vi.stubGlobal('fetch', fn)

    const rules = await fetchRules()
    expect(rules).toHaveLength(1)
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('4xx 不自动重试', async () => {
    const fn = vi.fn().mockResolvedValue(new Response(null, { status: 400 }))
    vi.stubGlobal('fetch', fn)

    await expect(fetchRules()).rejects.toThrow()
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
