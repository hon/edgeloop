# Scanner 扫描实时进度 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 Scanner 添加基于 SSE 的实时进度展示：百分比进度条、已扫描数/总数、匹配计数、增量匹配列表。

**Architecture:** 服务端新增 `POST /api/scan-all/stream` 端点返回 SSE 流，遍历 symbol 时推送 `progress` 和 `matched` 事件；前端使用 `fetch` + `ReadableStream` 读取 SSE 流并更新 UI。

**Tech Stack:** Fastify v5 (后端 SSE), React 19 (前端), Vitest (测试), MSW (mock)

---

### Task 1: 服务端 — 新增 `performScanStreamed()`

**Files:**
- Modify: `apps/scanner/server/scanner-service.ts`
- Modify: `apps/scanner/server/scanner-service.test.ts`

- [ ] **Step 1: 写 `scanner-service.test.ts` 中的测试**

在现有 `describe('ScannerService', ...)` 底部追加：

```typescript
import { performScanStreamed } from './scanner-service'

// ... existing tests ...

describe('performScanStreamed', () => {
  it('每个 symbol 扫描后都调用 onProgress', async () => {
    const plugin = new MockPlugin({
      candles: makeCandles(200, { close: 55 }),
    })

    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const emitter = { onProgress, onMatched }

    await performScanStreamed(plugin, {
      symbols: ['TEST:A', 'TEST:B', 'TEST:C'],
      interval: '1d',
      from: 100,
      to: 200,
      rules: [{ type: 'rsi', params: {} }],
    }, emitter)

    expect(onProgress).toHaveBeenCalledTimes(3)
    expect(onProgress).toHaveBeenNthCalledWith(1, {
      scanned: 1, total: 3, matched: 0, percent: 33,
    })
    expect(onProgress).toHaveBeenNthCalledWith(2, {
      scanned: 2, total: 3, matched: 0, percent: 67,
    })
    expect(onProgress).toHaveBeenNthCalledWith(3, {
      scanned: 3, total: 3, matched: 0, percent: 100,
    })
  })

  it('匹配时调用 onMatched', async () => {
    // RSI 规则在 close=70 时会触发超买信号
    const plugin = new MockPlugin({
      candles: makeCandles(200, { close: 75 }),
    })

    const onProgress = vi.fn()
    const onMatched = vi.fn()
    const emitter = { onProgress, onMatched }

    await performScanStreamed(plugin, {
      symbols: ['TEST:A'],
      interval: '1d',
      from: 100,
      to: 200,
      rules: [{ type: 'rsi', params: {} }],
    }, emitter)

    expect(onMatched).toHaveBeenCalledTimes(1)
    expect(onMatched).toHaveBeenCalledWith(
      expect.objectContaining({ symbol: 'TEST:A' }),
    )
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
cd apps/scanner
npx vitest run server/scanner-service.test.ts -t "performScanStreamed"
```
Expected: `FAIL — performScanStreamed not exported`

- [ ] **Step 3: 在 `scanner-service.ts` 中新增 `SSEEmitter` 接口和 `performScanStreamed()`**

在文件末尾追加：

```typescript
/** SSE 进度数据 */
export interface ScanProgress {
  scanned: number
  total: number
  matched: number
  percent: number
}

/** SSE 发射器回调接口 */
export interface SSEEmitter {
  onProgress(progress: ScanProgress): void
  onMatched(symbol: MatchedSymbol): void
}

/**
 * 使用 SSE 发射器执行扫描，每处理完一个 symbol 推送一次进度。
 *
 * @param plugin - 已连接的数据源插件
 * @param request - 扫描请求（不含 source 字段）
 * @param emitter - SSE 事件发射器回调
 */
export async function performScanStreamed(
  plugin: DataSourcePlugin,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
  emitter: SSEEmitter,
): Promise<void> {
  const matched: MatchedSymbol[] = []
  const total = request.symbols.length

  for (let i = 0; i < total; i++) {
    const symbol = request.symbols[i]
    const events = await fetchWithRetry(plugin, {
      type: 'candle',
      symbol,
      interval: request.interval as Interval,
      from: request.from,
      to: request.to,
    })

    if (total > 10) {
      await new Promise((resolve) => setTimeout(resolve, API_DELAY))
    }

    const candles = events.map((e) => e.payload as Candle)

    const evidence: Record<string, string> = {}
    let allPassed = true

    for (const ruleConfig of request.rules) {
      const rule = getRule(ruleConfig.type)
      const result = rule.evaluate(candles, ruleConfig.params)

      if (result === null) {
        allPassed = false
        break
      }

      evidence[ruleConfig.type] = result
    }

    if (allPassed) {
      matched.push({ symbol, name: symbol, interval: request.interval, evidence })
      emitter.onMatched({ symbol, name: symbol, interval: request.interval, evidence })
    }

    emitter.onProgress({
      scanned: i + 1,
      total,
      matched: matched.length,
      percent: Math.round(((i + 1) / total) * 100),
    })
  }
}
```

注意 `import` 顶部需要新增 `MatchedSymbol` 导入（如果尚未导入）。检查已有的 import：

```typescript
import type { MatchedSymbol, ScanRequest, ScanResponse } from './types'
```

已有 `MatchedSymbol` 导入，无需修改。

- [ ] **Step 4: 运行测试，确认通过**

```bash
cd apps/scanner
npx vitest run server/scanner-service.test.ts -t "performScanStreamed"
```
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add apps/scanner/server/scanner-service.ts apps/scanner/server/scanner-service.test.ts
git commit -m "feat(scanner): add performScanStreamed with SSEEmitter"
```

---

### Task 2: 服务端 — 新增 SSE 路由

**Files:**
- Modify: `apps/scanner/server/scanner-all-routes.ts`
- Modify: `apps/scanner/server/scanner-all-routes.test.ts`

- [ ] **Step 1: 写路由测试**

在 `scanner-all-routes.test.ts` 的现有 `describe('registerScannerAllRoutes', ...)` 内追加：

```typescript
it('POST /api/scan-all/stream 返回 SSE 事件流', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/scan-all/stream',
    payload: {
      source: 'test',
      rules: [{ type: 'rsi', params: {} }],
    },
  })

  expect(res.statusCode).toBe(200)
  expect(res.headers['content-type']).toContain('text/event-stream')

  const body = res.body
  expect(body).toContain('event: progress')
  expect(body).toContain('event: complete')
  // 验证 progress 事件包含期望字段
  expect(body).toContain('"scanned"')
  expect(body).toContain('"total"')
  expect(body).toContain('"percent"')
})

it('POST /api/scan-all/stream 无 rules 时返回 400', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/scan-all/stream',
    payload: { source: 'test' },
  })

  expect(res.statusCode).toBe(400)
})

it('POST /api/scan-all/stream 无数据源时返回 503', async () => {
  // 重新注册路由，不传 plugin
  const app2 = Fastify()
  await registerScannerAllRoutes(app2)

  const res = await app2.inject({
    method: 'POST',
    url: '/api/scan-all/stream',
    payload: {
      source: 'test',
      rules: [{ type: 'rsi', params: {} }],
    },
  })

  expect(res.statusCode).toBe(503)
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
cd apps/scanner
npx vitest run server/scanner-all-routes.test.ts -t "POST /api/scan-all/stream"
```
Expected: `FAIL — route not found 404`

- [ ] **Step 3: 在 `scanner-all-routes.ts` 中新增 SSE 路由**

在 `registerScannerAllRoutes` 函数的 `app.post('/api/scan-all', ...)` 之后追加：

```typescript
import { PassThrough } from 'node:stream'
import { performScanStreamed } from './scanner-service'
import type { SSEEmitter } from './scanner-service'
import type { SymbolDescriptor } from '@hon/trading-agents-types'
// ... existing code ...

  /**
   * 使用 SSE 流式执行全市场扫描。
   *
   * POST /api/scan-all/stream
   * 返回 text/event-stream，每个 symbol 扫描完后推送 progress 事件，
   * 发现匹配时推送 matched 事件。
   *
   * @body source, rules, interval?, from?, to?
   */
  app.post<{ Body: ScanAllRequest }>('/api/scan-all/stream', async (request, reply) => {
    if (!plugin) {
      return reply.status(503).send({ error: '无可用数据源，请先连接插件' })
    }

    const {
      interval = '1d',
      from = Date.now() - 90 * 86_400_000,
      to = Date.now(),
      rules,
    } = request.body

    if (!rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: rules' })
    }

    if (typeof interval !== 'string' || typeof from !== 'number' || typeof to !== 'number') {
      return reply.status(400).send({ error: '参数类型错误' })
    }

    reply.code(200)
      .header('Content-Type', 'text/event-stream')
      .header('Cache-Control', 'no-cache')
      .header('Connection', 'keep-alive')

    const descriptors: SymbolDescriptor[] = await plugin.availableSymbols()
    const symbols = descriptors.map(descriptorToSymbol)

    const stream = new PassThrough()

    const emitter: SSEEmitter = {
      onProgress: (progress) => {
        stream.push(`event: progress\ndata: ${JSON.stringify(progress)}\n\n`)
      },
      onMatched: (symbol) => {
        stream.push(`event: matched\ndata: ${JSON.stringify(symbol)}\n\n`)
      },
    }

    performScanStreamed(plugin, { symbols, interval, from, to, rules }, emitter)
      .then(() => {
        stream.push(`event: complete\ndata: {"matched":0}\n\n`)
        stream.push(null)
      })
      .catch((err: Error) => {
        stream.push(`event: error\ndata: ${JSON.stringify({ message: err.message })}\n\n`)
        stream.push(null)
      })

    return reply.send(stream)
  })
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
cd apps/scanner
npx vitest run server/scanner-all-routes.test.ts
```
Expected: ALL PASS

- [ ] **Step 5: 提交**

```bash
git add apps/scanner/server/scanner-all-routes.ts apps/scanner/server/scanner-all-routes.test.ts
git commit -m "feat(scanner): add POST /api/scan-all/stream SSE route"
```

---

### Task 3: 前端 — 新增 SSE 事件类型和客户端

**Files:**
- Modify: `apps/scanner/web/src/types.ts`
- Modify: `apps/scanner/web/src/api/scan.ts`
- Modify: `apps/scanner/web/src/api/scan.test.ts`

- [ ] **Step 1: 在 `types.ts` 中新增 SSE 事件类型**

追加到文件末尾：

```typescript
/** SSE 进度事件 */
export interface ScanProgressEvent {
  scanned: number
  total: number
  matched: number
  percent: number
}

/** SSE 完成事件 */
export interface ScanCompleteEvent {
  matched: number
}

/** SSE 错误事件 */
export interface ScanErrorEvent {
  message: string
}
```

- [ ] **Step 2: 写 `scan.test.ts` 中 `scanAllStream` 的测试**

在现有 `describe('scan API', ...)` 内追加：

```typescript
import { scanAllStream } from './scan'
import type { MatchedSymbol, ScanProgressEvent } from '../types'

// ... existing tests ...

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

    // mock 全局 fetch
    const originalFetch = globalThis.fetch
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

    globalThis.fetch = originalFetch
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

    globalThis.fetch = originalFetch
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

    globalThis.fetch = originalFetch
  })

  it('网络错误时调用 onError', async () => {
    const onError = vi.fn()

    globalThis.fetch = vi.fn().mockRejectedValue(new Error('网络错误'))

    await scanAllStream({ source: 'test', ruleType: 'rsi' }, {
      onProgress: vi.fn(), onMatched: vi.fn(), onComplete: vi.fn(), onError,
    })

    expect(onError).toHaveBeenCalledOnce()

    globalThis.fetch = originalFetch
  })
})
```

- [ ] **Step 3: 运行测试，确认失败**

```bash
cd apps/scanner/web
npx vitest run src/api/scan.test.ts -t "scanAllStream"
```
Expected: FAIL — `scanAllStream not exported`

- [ ] **Step 4: 在 `api/scan.ts` 中实现 `scanAllStream()`**

```typescript
import type { RuleMeta, ScanResponse } from '../types'
import type { MatchedSymbol, ScanProgressEvent, ScanCompleteEvent, ScanErrorEvent } from '../types'

// ... existing handleFetch, fetchRules, scanAll ...

/** SSE 流回调接口 */
export interface StreamCallbacks {
  onProgress?: (progress: ScanProgressEvent) => void
  onMatched?: (symbol: MatchedSymbol) => void
  onComplete?: (result: ScanCompleteEvent) => void
  onError?: (error: string) => void
}

/**
 * 使用 SSE 流式执行扫描，通过回调实时获取进度和匹配结果。
 *
 * @param options - 扫描参数
 * @param callbacks - 事件回调
 */
export async function scanAllStream(
  options: { source: string; ruleType: string },
  callbacks: StreamCallbacks,
): Promise<void> {
  const { onProgress, onMatched, onComplete, onError } = callbacks

  try {
    const res = await fetch(`${API_BASE}/scan-all/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: options.source,
        rules: [{ type: options.ruleType, params: {} }],
      }),
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      onError?.(text || `请求失败: ${res.status}`)
      return
    }

    if (!res.body) {
      onError?.('浏览器不支持流式响应')
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let currentEvent = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })

      // 按行处理 SSE 事件
      const lines = buffer.split('\n')
      buffer = ''

      for (const line of lines) {
        if (line.startsWith('event: ')) {
          currentEvent = line.slice(7).trim()
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6)

          try {
            const parsed = JSON.parse(data)

            switch (currentEvent) {
              case 'progress':
                onProgress?.(parsed as ScanProgressEvent)
                break
              case 'matched':
                onMatched?.(parsed as MatchedSymbol)
                break
              case 'complete':
                onComplete?.(parsed as ScanCompleteEvent)
                break
              case 'error':
                onError?.(parsed.message ?? JSON.stringify(parsed))
                break
            }
          } catch {
            // 跳过格式错误的事件
          }
        }
        // 空行表示事件结束，重置 currentEvent
        if (line === '') {
          currentEvent = ''
        }
      }
    }
  } catch (e) {
    const message = e instanceof TypeError ? '网络错误' : (e instanceof Error ? e.message : '扫描失败')
    onError?.(message)
  }
}
```

- [ ] **Step 5: 运行测试，确认通过**

```bash
cd apps/scanner/web
npx vitest run src/api/scan.test.ts -t "scanAllStream"
```
Expected: PASS

- [ ] **Step 6: 提交**

```bash
git add apps/scanner/web/src/types.ts apps/scanner/web/src/api/scan.ts apps/scanner/web/src/api/scan.test.ts
git commit -m "feat(scanner-ui): add SSE types and scanAllStream client"
```

---

### Task 4: 前端 — 更新 App.tsx 添加进度状态

**Files:**
- Modify: `apps/scanner/web/src/App.tsx`
- Modify: `apps/scanner/web/src/App.test.tsx`

- [ ] **Step 1: 更新 App 测试**

修改 `App.test.tsx`，将"完整流程：选市场 → 选规则 → 扫描 → 显示结果"中的集成测试改为使用 mock 的 SSE 响应：

因为集成测试使用 MSW mock handler（`handlers.ts` 中的 `POST /api/scan-all`），而我们新增的路由是 `POST /api/scan-all/stream`，新增的 handler 需要 mock SSE 响应。

在 `apps/scanner/web/src/test/mocks/handlers.ts` 中追加 SSE handler：

```typescript
http.post('/api/scan-all/stream', async () => {
  const encoder = new TextEncoder()
  const body = [
    'event: progress',
    'data: {"scanned":1,"total":1,"matched":1,"percent":100}',
    '',
    'event: matched',
    'data: {"symbol":"ALPACA:BTC/USD","name":"BTC/USD","interval":"1d","evidence":{"rsi":"触发信号"}}',
    '',
    'event: complete',
    'data: {"matched":1}',
    '',
  ].join('\n')

  return new HttpResponse(body, {
    headers: { 'Content-Type': 'text/event-stream' },
  })
})
```

更新 `errorHandlers`，追加 `scanStream500` 错误处理器和 `emptyScanStream`。

在 `errorHandlers` 里追加：

```typescript
scanStream500: [http.post('/api/scan-all/stream', () => new HttpResponse(null, { status: 500 }))],
emptyScanStream: [http.post('/api/scan-all/stream', () => {
  const body = [
    'event: progress',
    'data: {"scanned":1,"total":1,"matched":0,"percent":100}',
    '',
    'event: complete',
    'data: {"matched":0}',
    '',
  ].join('\n')
  return new HttpResponse(body, { headers: { 'Content-Type': 'text/event-stream' } })
})],
```

现在更新 `App.test.tsx` 集成测试：

```typescript
it('完整流程：选市场 → 选规则 → 扫描 → 显示结果', async () => {
  render(<App />)
  await screen.findByText('RSI')

  await userEvent.click(screen.getByText('OKX 永续合约'))
  await userEvent.click(screen.getByText('MACD'))
  await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

  // 应该先看到进度条
  await waitFor(() => {
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  // 扫描完成后看到结果
  await waitFor(() => {
    expect(screen.getByText('ALPACA:BTC/USD')).toBeInTheDocument()
  })
  expect(screen.getByText('触发信号')).toBeInTheDocument()
})

it('扫描结果为空时不显示结果', async () => {
  render(<App />)
  await screen.findByText('RSI')

  server.use(...errorHandlers.emptyScanStream)
  await userEvent.click(screen.getByRole('button', { name: /开始扫描/ }))

  await waitFor(() => {
    expect(screen.queryByText('ALPACA:BTC/USD')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
cd apps/scanner/web
npx vitest run src/App.test.tsx
```
Expected: FAIL (App 还没改，不调用 scanAllStream)

- [ ] **Step 3: 修改 `App.tsx`**

增加进度状态，修改 `handleScan` 使用 `scanAllStream`：

```typescript
import { useState, useEffect, type FC } from 'react'
import MarketSelector from './components/MarketSelector'
import RulePicker from './components/RulePicker'
import ScanButton from './components/ScanButton'
import ScanResult from './components/ScanResult'
import { fetchRules, scanAllStream } from './api/scan'
import type { RuleMeta, MatchedSymbol } from './types'

const App: FC = () => {
  const [source, setSource] = useState('tickflow')
  const [rules, setRules] = useState<RuleMeta[]>([])
  const [selectedRule, setSelectedRule] = useState('')
  const [scanning, setScanning] = useState(false)
  const [matched, setMatched] = useState<MatchedSymbol[]>([])
  const [error, setError] = useState<string | null>(null)
  const [rulesLoading, setRulesLoading] = useState(true)

  // 新增进度状态
  const [total, setTotal] = useState(0)
  const [scanned, setScanned] = useState(0)
  const [matchedCount, setMatchedCount] = useState(0)

  useEffect(() => {
    fetchRules()
      .then((data) => {
        setRules(data)
        if (data.length > 0) setSelectedRule(data[0].id)
      })
      .catch((e) => setError(e.message))
      .finally(() => setRulesLoading(false))
  }, [])

  const handleScan = async () => {
    if (!selectedRule) return
    setScanning(true)
    setError(null)
    setMatched([])
    setTotal(0)
    setScanned(0)
    setMatchedCount(0)

    await scanAllStream({ source, ruleType: selectedRule }, {
      onProgress: ({ scanned, total, matched }) => {
        setScanned(scanned)
        setTotal(total)
        setMatchedCount(matched)
      },
      onMatched: (symbol) => {
        setMatched((prev) => [...prev, symbol])
      },
      onComplete: () => {
        setScanning(false)
      },
      onError: (message) => {
        setError(message)
        setScanning(false)
      },
    })
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Scanner</h1>
        <p className="app-subtitle">交易扫描器</p>
      </header>
      <main className="app-main">
        <MarketSelector value={source} onChange={setSource} />
        <RulePicker
          rules={rules}
          selected={selectedRule}
          onSelect={setSelectedRule}
          loading={rulesLoading}
        />
        <ScanButton
          disabled={!selectedRule}
          scanning={scanning}
          onClick={handleScan}
        />
        <ScanResult
          matched={matched}
          scanning={scanning}
          error={error}
          total={total}
          scanned={scanned}
          matchedCount={matchedCount}
        />
      </main>
    </div>
  )
}

export default App
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
cd apps/scanner/web
npx vitest run src/App.test.tsx
```
Expected: PASS

- [ ] **Step 5: 提交**

```bash
git add apps/scanner/web/src/App.tsx apps/scanner/web/src/App.test.tsx apps/scanner/web/src/test/mocks/handlers.ts
git commit -m "feat(scanner-ui): integrate SSE progress state in App"
```

---

### Task 5: 前端 — 更新 ScanResult 显示实时进度

**Files:**
- Modify: `apps/scanner/web/src/components/ScanResult.tsx`
- Modify: `apps/scanner/web/src/components/ScanResult.test.tsx`
- Modify: `apps/scanner/web/src/App.css`

- [ ] **Step 1: 更新 ScanResult 测试**

将已有的扫描进度条测试更新为验证百分比、计数：

```typescript
import { render, screen, cleanup } from '@testing-library/react'
import ScanResult from './ScanResult'

// ... existing test setup and mockMatched ...

describe('ScanResult', () => {
  it('扫描中显示进度条和计数', () => {
    render(
      <ScanResult
        matched={[]}
        scanning={true}
        error={null}
        total={100}
        scanned={35}
        matchedCount={3}
      />,
    )
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    expect(screen.getByText('35 / 100')).toBeInTheDocument()
    expect(screen.getByText('35%')).toBeInTheDocument()
    expect(screen.getByText('已匹配: 3')).toBeInTheDocument()
  })

  it('扫描中不显示已完成结果', () => {
    render(
      <ScanResult
        matched={mockMatched}
        scanning={true}
        error={null}
        total={100}
        scanned={50}
        matchedCount={1}
      />,
    )
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    expect(screen.queryByText('ALPACA:BTC/USD')).not.toBeInTheDocument()
  })

  it('扫描中显示实时匹配列表', () => {
    render(
      <ScanResult
        matched={mockMatched}
        scanning={true}
        error={null}
        total={100}
        scanned={50}
        matchedCount={1}
      />,
    )
    // matched 列表在扫描中也会显示增量
    expect(screen.getByText('ALPACA:BTC/USD')).toBeInTheDocument()
  })

  // ... existing error and result tests stay the same ...
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
cd apps/scanner/web
npx vitest run src/components/ScanResult.test.tsx
```
Expected: FAIL (ScanResult 还没更新 props)

- [ ] **Step 3: 更新 ScanResult.tsx**

```typescript
import type { FC } from 'react'
import type { MatchedSymbol } from '../types'

interface Props {
  matched: MatchedSymbol[]
  scanning: boolean
  error: string | null
  total?: number
  scanned?: number
  matchedCount?: number
}

const ScanResult: FC<Props> = ({ matched, scanning, error, total = 0, scanned = 0, matchedCount = 0 }) => {
  if (scanning) {
    const percent = total > 0 ? Math.round((scanned / total) * 100) : 0

    return (
      <div className="scan-progress" role="progressbar" aria-label="扫描进度">
        <div className="progress-track">
          <div
            className="progress-bar-fill"
            style={{ width: `${percent}%` }}
          />
        </div>
        <div className="progress-stats">
          <span className="progress-fraction">{scanned} / {total}</span>
          <span className="progress-percent">{percent}%</span>
          <span className="progress-matched">已匹配: {matchedCount}</span>
        </div>
        {matched.length > 0 && (
          <div className="progress-matches">
            {matched.map((item) => (
              <div key={item.symbol} className="result-item">
                <div className="result-info">
                  <span className="result-symbol">{item.symbol}</span>
                </div>
                <div className="result-evidence">
                  {Object.entries(item.evidence).map(([key, val]) => (
                    <span key={key} className="evidence-tag">{val}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }
  if (error) {
    return (
      <div className="scan-result">
        <div className="error-message">❌ {error}</div>
      </div>
    )
  }
  if (matched.length === 0) return null

  return (
    <div className="scan-result">
      <label className="section-label">
        扫描结果（{matched.length} 个匹配）
      </label>
      <div className="result-list">
        {matched.map((item) => (
          <div key={item.symbol} className="result-item">
            <div className="result-info">
              <span className="result-symbol">{item.symbol}</span>
              <span className="result-name">{item.name}</span>
            </div>
            <div className="result-evidence">
              {Object.entries(item.evidence).map(([key, val]) => (
                <span key={key} className="evidence-tag">{val}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default ScanResult
```

- [ ] **Step 4: 更新 `App.css` 进度条样式**

将原有的 `.scan-progress` 等样式替换为：

```css
/* Scan Progress */
.scan-progress {
  margin-top: 4px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 0;
}

.progress-track {
  width: 100%;
  height: 8px;
  background: var(--border);
  border-radius: 4px;
  overflow: hidden;
}

.progress-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent), #6366f1);
  border-radius: 4px;
  transition: width 0.3s ease;
}

.progress-stats {
  display: flex;
  gap: 16px;
  align-items: center;
  font-size: 13px;
  color: var(--dim);
}

.progress-fraction {
  font-variant-numeric: tabular-nums;
}

.progress-percent {
  font-weight: 600;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}

.progress-matched {
  margin-left: auto;
  color: var(--accent);
}

.progress-matches {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
}
```

- [ ] **Step 5: 运行测试，确认通过**

```bash
cd apps/scanner/web
npx vitest run src/components/ScanResult.test.tsx
```
Expected: PASS

- [ ] **Step 6: 运行全部前端测试确认无回归**

```bash
cd apps/scanner/web
npx vitest run
```
Expected: ALL PASS

- [ ] **Step 7: 提交**

```bash
git add apps/scanner/web/src/components/ScanResult.tsx apps/scanner/web/src/components/ScanResult.test.tsx apps/scanner/web/src/App.css
git commit -m "feat(scanner-ui): show real-time progress bar with counts in ScanResult"
```

---

### Task 6: 全量回归验证

- [ ] **Step 1: 运行所有测试**

```bash
cd apps/scanner
npx vitest run
cd apps/scanner/web
npx vitest run
```

Expected: ALL PASS (前端 25+ 测试，后端 55+ 测试)

- [ ] **Step 2: 最终提交（如有遗漏）**

```bash
git add -A
git commit -m "chore: finalize scan progress feature"
```

---

## 自检清单

- [x] **规范覆盖**: `performScanStreamed` (Task 1), SSE 路由 (Task 2), SSE 客户端 (Task 3), 前端状态 (Task 4), 进度展示 (Task 5)
- [x] **无占位符**: 所有步骤包含完整代码
- [x] **类型一致性**: `SSEEmitter`, `ScanProgress`, `StreamCallbacks` 接口在前后端一致
