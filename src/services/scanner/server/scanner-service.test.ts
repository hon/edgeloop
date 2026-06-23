import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { performScan, performScanStreamed } from './scanner-service'

/** Mock fetch 返回 Runner oneShot 响应 */
function mockFetch(response: any, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(response),
    text: () => Promise.resolve(JSON.stringify(response)),
  } as Response
}

describe('performScan', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('委托 Runner oneShot 并返回匹配标的', async () => {
    vi.mocked(fetch).mockResolvedValue(mockFetch({
      matched: [
        { symbol: 'TEST:BTC', signals: [{ ruleId: 'rsi-oversold', evidence: 'RSI=28', ruleName: 'RSI超卖', verdict: 'LONG', confidence: 0.9, params: {}, evaluatedAt: Date.now() }] },
      ],
      durationMs: 150,
    } as any))

    const result = await performScan(undefined, {
      symbols: ['TEST:BTC'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'rsi-oversold', params: {} }],
    })

    expect(result.matched).toHaveLength(1)
    expect(result.matched[0].symbol).toBe('TEST:BTC')
    expect(result.matched[0].evidence).toEqual({ 'rsi-oversold': 'RSI=28' })
  })

  it('Runner 错误时抛出异常', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve('Internal error'),
    } as Response)

    await expect(
      performScan(undefined, {
        symbols: ['TEST:BTC'],
        interval: '1h',
        from: 1000,
        to: 2000,
        rules: [{ type: 'rsi-oversold', params: {} }],
      }),
    ).rejects.toThrow('Runner returned 500')
  })
})

describe('performScanStreamed', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('逐标的扫描并推送进度，仅匹配的标的触发 onMatched', async () => {
    // 模拟逐标的 Runner 调用：只有 TEST:A 匹配，其余返回空
    vi.mocked(fetch)
      .mockResolvedValueOnce(mockFetch({
        matched: [{ symbol: 'TEST:A', signals: [{ ruleId: 'rsi-oversold', evidence: 'RSI=28', ruleName: 'RSI超卖', verdict: 'LONG', confidence: 0.9, params: {}, evaluatedAt: Date.now() }] }],
        durationMs: 100,
      } as any))
      .mockResolvedValue(mockFetch({
        matched: [],
        durationMs: 100,
      } as any))

    const onProgress = vi.fn()
    const onMatched = vi.fn()

    await performScanStreamed(undefined, {
      symbols: ['TEST:A', 'TEST:B', 'TEST:C'],
      interval: '1D',
      from: 100,
      to: 200,
      rules: [{ type: 'rsi-oversold', params: {} }],
    }, { onProgress, onMatched })

    expect(onProgress).toHaveBeenCalledTimes(3)
    expect(onMatched).toHaveBeenCalledTimes(1)
    expect(onMatched).toHaveBeenCalledWith(expect.objectContaining({ symbol: 'TEST:A' }))
  })

  it('单个标的扫描失败不中断整体流程', async () => {
    // TEST:B 的 Runner 调用返回 500，其余正常
    vi.mocked(fetch)
      .mockResolvedValueOnce(mockFetch({
        matched: [{ symbol: 'TEST:A', signals: [] }],
        durationMs: 100,
      } as any))
      .mockRejectedValueOnce(new Error('Runner 500'))
      .mockResolvedValueOnce(mockFetch({
        matched: [{ symbol: 'TEST:C', signals: [] }],
        durationMs: 100,
      } as any))

    const onProgress = vi.fn()
    const onMatched = vi.fn()

    const count = await performScanStreamed(undefined, {
      symbols: ['TEST:A', 'TEST:B', 'TEST:C'],
      interval: '1D',
      from: 100,
      to: 200,
      rules: [{ type: 'rsi-oversold', params: {} }],
    }, { onProgress, onMatched })

    expect(onProgress).toHaveBeenCalledTimes(3)
    expect(onMatched).toHaveBeenCalledTimes(2) // TEST:A + TEST:C
    expect(count).toBe(2)
  })
})
