# OKX 市场数据插件 — 实施计划

> **给 agentic worker:** 使用 `subagent-driven-development`（推荐）或 `executing-plans` skill 按任务逐步实施。步骤使用复选框 `- [ ]` 语法跟踪。

**目标:** 实现 `@hon/trading-agents/market-data-okx-plugin` 包，通过 `DataSourcePlugin` 接口提供 OKX 永续合约 K 线数据。

**架构:** `OkxClient`（HMAC 签名 REST 客户端）→ `Mappers`（OKX 数组转 Candle）→ `OkxPlugin`（DataSourcePlugin 实现）

**技术栈:** TypeScript, RxJS, Node.js, OKX REST API v5

**参考实现:** `packages/market-data-tickflow-plugin/` 的代码结构和模式

---

### Task 1: Package 脚手架

**Files:**
- Create: `packages/market-data-okx-plugin/package.json`
- Create: `packages/market-data-okx-plugin/tsconfig.json`
- Create: `packages/market-data-okx-plugin/tsup.config.ts`

- [ ] **Step 1: 创建 `package.json`**

```json
{
  "name": "@hon/trading-agents/market-data-okx-plugin",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "rxjs": "^7.8.0"
  },
  "devDependencies": {
    "@hon/trading-agents-types": "workspace:*",
    "@hon/trading-agents/market-data": "workspace:*",
    "@types/node": "^22.19.20",
    "tsup": "^8.4.0",
    "typescript": "^6.0.0",
    "vitest": "^4.0.0"
  }
}
```

- [ ] **Step 2: 创建 `tsconfig.json`**

从 `packages/market-data-tickflow-plugin/tsconfig.json` 复制。

```bash
cp packages/market-data-tickflow-plugin/tsconfig.json packages/market-data-okx-plugin/tsconfig.json
```

- [ ] **Step 3: 创建 `tsup.config.ts`**

从 `packages/market-data-tickflow-plugin/tsup.config.ts` 复制。

```bash
cp packages/market-data-tickflow-plugin/tsup.config.ts packages/market-data-okx-plugin/tsup.config.ts
```

- [ ] **Step 4: 安装依赖**

```bash
pnpm install
```

---

### Task 2: 类型定义

**Files:**
- Create: `packages/market-data-okx-plugin/src/types.ts`

- [ ] **Step 1: 创建类型文件**

```typescript
export interface OkxClientConfig {
  apiKey: string
  secretKey: string
  passphrase: string
  baseUrl?: string
}

export interface GetCandlesParams {
  instId: string
  bar?: string
  after?: number
  before?: number
  limit?: number
}

/**
 * OKX K 线 API 返回的原始行数据
 * [ts, o, h, l, c, vol, volCcy, volCcyQuote, confirm]
 */
export type OkxCandleRow = [
  ts: string,
  open: string,
  high: string,
  low: string,
  close: string,
  volume: string,
  volCcy: string,
  volCcyQuote: string,
  confirm: string,
]
```

- [ ] **Step 2: 确认类型编译通过**

```bash
cd packages/market-data-okx-plugin && npx tsc --noEmit
```

---

### Task 3: Mappers — 数据映射（TDD）

**Files:**
- Create: `packages/market-data-okx-plugin/src/mappers.test.ts`
- Create: `packages/market-data-okx-plugin/src/mappers.ts`

- [ ] **Step 1: 编写映射函数的失败测试**

```typescript
// mappers.test.ts
import { describe, it, expect } from 'vitest'
import { okxCandleRowToCandle, intervalToOkxBar, parseSymbol } from './mappers'
import { interval } from '@hon/trading-agents-types'

describe('parseSymbol', () => {
  it('extracts instId from OKX:BTC-USDT-SWAP', () => {
    expect(parseSymbol('OKX:BTC-USDT-SWAP')).toBe('BTC-USDT-SWAP')
  })

  it('throws on invalid format', () => {
    expect(() => parseSymbol('invalid')).toThrow('无效的 OKX 符号格式')
  })
})

describe('intervalToOkxBar', () => {
  it('converts lowercase interval to OKX bar format', () => {
    expect(intervalToOkxBar(interval('1m'))).toBe('1m')
    expect(intervalToOkxBar(interval('5m'))).toBe('5m')
    expect(intervalToOkxBar(interval('1h'))).toBe('1H')
    expect(intervalToOkxBar(interval('4h'))).toBe('4H')
    expect(intervalToOkxBar(interval('1d'))).toBe('1D')
    expect(intervalToOkxBar(interval('1w'))).toBe('1W')
  })
})

describe('okxCandleRowToCandle', () => {
  it('converts OKX row to Candle', () => {
    const row: string[] = ['1780732800000', '60971.5', '61476.8', '60841.7', '61330.5', '347585.44']
    const result = okxCandleRowToCandle(row, interval('1H'))
    expect(result).toEqual({
      interval: '1H',
      open: 60971.5,
      high: 61476.8,
      low: 60841.7,
      close: 61330.5,
      volume: 347585.44,
    })
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd packages/market-data-okx-plugin && npx vitest run src/mappers.test.ts
```
预期: FAIL — mappers 模块不存在

- [ ] **Step 3: 实现映射函数**

```typescript
// mappers.ts
import type { Candle, Interval } from '@hon/trading-agents-types'

export function parseSymbol(symbol: string): string {
  const parts = symbol.split(':')
  if (parts.length !== 2 || parts[0] !== 'OKX') {
    throw new Error('无效的 OKX 符号格式，期望 OKX:INST_ID')
  }
  return parts[1]
}

export function intervalToOkxBar(interval: Interval): string {
  // OKX 使用大写 H/D/W，而我们标准格式是小写
  return interval.replace(/([hdw])$/, (_, c) => c.toUpperCase())
}

export function okxCandleRowToCandle(row: string[], interval: Interval): Candle {
  return {
    interval,
    open: Number.parseFloat(row[1]),
    high: Number.parseFloat(row[2]),
    low: Number.parseFloat(row[3]),
    close: Number.parseFloat(row[4]),
    volume: Number.parseFloat(row[5]),
  }
}

export function okxCandlesToCandles(rows: string[][], interval: Interval): Candle[] {
  return rows.map((row) => okxCandleRowToCandle(row, interval))
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
cd packages/market-data-okx-plugin && npx vitest run src/mappers.test.ts
```
预期: PASS

- [ ] **Step 5: 提交**

```bash
git add packages/market-data-okx-plugin/src/mappers.test.ts packages/market-data-okx-plugin/src/mappers.ts
git commit -m "feat(okx): add data mappers for OKX candle format"
```

---

### Task 4: OkxClient — REST API 客户端（TDD）

**Files:**
- Create: `packages/market-data-okx-plugin/src/client.test.ts`
- Create: `packages/market-data-okx-plugin/src/client.ts`

- [ ] **Step 1: 编写 client 的失败测试**

```typescript
// client.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { OkxClient } from './client'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch

describe('OkxClient', () => {
  const config = {
    apiKey: 'test-api-key',
    secretKey: 'test-secret-key',
    passphrase: 'test-passphrase',
  }

  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('uses default baseUrl https://www.okx.com', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const client = new OkxClient(config)
    await client.getCandles({ instId: 'BTC-USDT-SWAP' })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('https://www.okx.com'),
      expect.any(Object),
    )
  })

  it('uses configured baseUrl', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const client = new OkxClient({ ...config, baseUrl: 'https://test.okx.com' })
    await client.getCandles({ instId: 'BTC-USDT-SWAP' })
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('https://test.okx.com'),
      expect.any(Object),
    )
  })

  it('sets auth headers on every request', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const client = new OkxClient(config)
    await client.getCandles({ instId: 'BTC-USDT-SWAP' })

    const callUrl = mockFetch.mock.calls[0][0] as string
    const callHeaders = mockFetch.mock.calls[0][1]?.headers as Record<string, string>

    expect(callHeaders['OK-ACCESS-KEY']).toBe('test-api-key')
    expect(callHeaders['OK-ACCESS-PASSPHRASE']).toBe('test-passphrase')
    expect(callHeaders['OK-ACCESS-TIMESTAMP']).toBeDefined()
    expect(callHeaders['OK-ACCESS-SIGN']).toBeDefined()
  })

  it('returns candle data on success', async () => {
    const mockData = [
      ['1780732800000', '60971.5', '61476.8', '60841.7', '61330.5', '347585.44', '3475.8544', '212820783.40972', '0'],
      ['1780729200000', '60757.7', '61206.2', '60700.1', '60971.6', '389860.86', '3898.6086', '237682079.02167', '1'],
    ]
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', msg: '', data: mockData }),
    })
    const client = new OkxClient(config)
    const result = await client.getCandles({ instId: 'BTC-USDT-SWAP', bar: '1H', limit: 2 })
    expect(result).toHaveLength(2)
    expect(result[0][0]).toBe('1780732800000')
  })

  it('throws on API error code', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '51000', msg: 'Invalid parameter' }),
    })
    const client = new OkxClient(config)
    await expect(client.getCandles({ instId: 'INVALID' })).rejects.toThrow('OKX API error 51000: Invalid parameter')
  })

  it('throws on HTTP error', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      json: async () => ({ code: '0', msg: '' }),
    })
    const client = new OkxClient(config)
    await expect(client.getCandles({ instId: 'BTC-USDT-SWAP' })).rejects.toThrow('429')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd packages/market-data-okx-plugin && npx vitest run src/client.test.ts
```
预期: FAIL

- [ ] **Step 3: 实现 OkxClient**

```typescript
// client.ts
import type { OkxClientConfig, GetCandlesParams } from './types'

export class OkxClient {
  private baseUrl: string
  private apiKey: string
  private secretKey: string
  private passphrase: string

  constructor(config: OkxClientConfig) {
    this.baseUrl = config.baseUrl ?? 'https://www.okx.com'
    this.apiKey = config.apiKey
    this.secretKey = config.secretKey
    this.passphrase = config.passphrase
  }

  private async sign(
    timestamp: string,
    method: string,
    requestPath: string,
    body: string,
  ): Promise<string> {
    const encoder = new TextEncoder()
    const message = timestamp + method + requestPath + body
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(this.secretKey),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    )
    const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message))
    return btoa(String.fromCharCode(...new Uint8Array(signature)))
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    queryParams?: Record<string, string | number | undefined>,
  ): Promise<T> {
    let requestPath = path
    if (queryParams) {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(queryParams)) {
        if (value !== undefined) params.set(key, String(value))
      }
      const qs = params.toString()
      if (qs) requestPath += '?' + qs
    }

    const timestamp = new Date().toISOString()
    const url = `${this.baseUrl}${requestPath}`
    const sign = await this.sign(timestamp, method, requestPath, '')

    const headers: Record<string, string> = {
      'OK-ACCESS-KEY': this.apiKey,
      'OK-ACCESS-SIGN': sign,
      'OK-ACCESS-TIMESTAMP': timestamp,
      'OK-ACCESS-PASSPHRASE': this.passphrase,
      'Content-Type': 'application/json',
    }

    const res = await fetch(url, { method, headers })
    const body = (await res.json()) as { code: string; msg: string; data: T }

    if (!res.ok) {
      throw new Error(`OKX HTTP error: ${res.status} ${res.statusText}`)
    }

    if (body.code !== '0') {
      throw new Error(`OKX API error ${body.code}: ${body.msg}`)
    }

    return body.data
  }

  async getCandles(params: GetCandlesParams): Promise<string[][]> {
    return this.request<string[][]>('GET', '/api/v5/market/candles', {
      instId: params.instId,
      bar: params.bar,
      after: params.after,
      before: params.before,
      limit: params.limit,
    })
  }

  async getInstruments(): Promise<string[][]> {
    return this.request<string[][]>('GET', '/api/v5/public/instruments', {
      instType: 'SWAP',
    })
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
cd packages/market-data-okx-plugin && npx vitest run src/client.test.ts
```
预期: PASS

- [ ] **Step 5: 提交**

```bash
git add packages/market-data-okx-plugin/src/client.test.ts packages/market-data-okx-plugin/src/client.ts
git commit -m "feat(okx): implement OkxClient with HMAC signing"
```

---

### Task 5: OkxPlugin — DataSourcePlugin 实现（TDD）

**Files:**
- Create: `packages/market-data-okx-plugin/src/plugin.test.ts`
- Create: `packages/market-data-okx-plugin/src/plugin.ts`

- [ ] **Step 1: 编写 plugin 的失败测试**

```typescript
// plugin.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { OkxPlugin } from './plugin'
import { interval } from '@hon/trading-agents-types'

const mockFetch = vi.fn()
globalThis.fetch = mockFetch

describe('OkxPlugin', () => {
  const config = {
    apiKey: 'test-key',
    secretKey: 'test-secret',
    passphrase: 'test-pass',
  }

  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('has id "okx"', () => {
    const plugin = new OkxPlugin(config)
    expect(plugin.id).toBe('okx')
  })

  it('connect initializes client', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const plugin = new OkxPlugin(config)
    await expect(plugin.connect({})).resolves.toBeUndefined()
  })

  it('disconnect clears client', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ code: '0', data: [] }),
    })
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    await plugin.disconnect()
    await expect(plugin.availableSymbols()).rejects.toThrow('Plugin not connected')
  })

  it('availableSymbols returns SymbolDescriptor[]', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: '0',
        data: [
          { instId: 'BTC-USDT-SWAP', baseCcy: 'BTC', quoteCcy: 'USDT', instType: 'SWAP' },
          { instId: 'ETH-USDT-SWAP', baseCcy: 'ETH', quoteCcy: 'USDT', instType: 'SWAP' },
        ],
      }),
    })
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    const symbols = await plugin.availableSymbols()
    expect(symbols).toHaveLength(2)
    expect(symbols[0]).toEqual({ exchange: 'OKX', base: 'BTC-USDT-SWAP' })
    expect(symbols[1]).toEqual({ exchange: 'OKX', base: 'ETH-USDT-SWAP' })
  })

  it('fetchHistorical with type candle returns MarketDataEvent[]', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        code: '0',
        data: [
          ['1780732800000', '60971.5', '61476.8', '60841.7', '61330.5', '347585.44', '3475.8544', '212820783.40972', '0'],
        ],
      }),
    })
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      from: 1780732800000,
      to: 1780736400000,
      interval: interval('1H'),
    })
    expect(result).toHaveLength(1)
    expect(result[0].type).toBe('candle')
    if (result[0].type === 'candle') {
      expect(result[0].meta.symbol).toBe('OKX:BTC-USDT-SWAP')
      expect(result[0].meta.source).toBe('okx')
      expect(result[0].payload.open).toBe(60971.5)
    }
  })

  it('fetchHistorical with non-candle type throws', async () => {
    const plugin = new OkxPlugin(config)
    await plugin.connect({})
    await expect(
      plugin.fetchHistorical({ type: 'trade', symbol: 'OKX:BTC-USDT-SWAP', from: 1000, to: 2000 }),
    ).rejects.toThrow('不支持的数据类型')
  })

  it('subscribe throws not supported', () => {
    const plugin = new OkxPlugin(config)
    expect(() => plugin.subscribe('OKX:BTC-USDT-SWAP')).toThrow('暂不支持实时订阅')
  })

  it('unsubscribe is a no-op', () => {
    const plugin = new OkxPlugin(config)
    expect(() => plugin.unsubscribe('OKX:BTC-USDT-SWAP')).not.toThrow()
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

```bash
cd packages/market-data-okx-plugin && npx vitest run src/plugin.test.ts
```
预期: FAIL

- [ ] **Step 3: 实现 OkxPlugin（同时更新 client.ts 的 getInstruments 返回类型）**

```typescript
// plugin.ts
import { Observable } from 'rxjs'
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { MarketDataEvent, HistoricalQuery, SymbolDescriptor } from '@hon/trading-agents-types'
import { OkxClient } from './client'
import type { OkxClientConfig } from './types'
import { parseSymbol, intervalToOkxBar, okxCandlesToCandles } from './mappers'

export class OkxPlugin implements DataSourcePlugin {
  id = 'okx'
  private client: OkxClient | undefined
  private config: OkxClientConfig

  constructor(config: OkxClientConfig) {
    this.config = config
  }

  async connect(_config: Record<string, unknown>): Promise<void> {
    this.client = new OkxClient({
      apiKey: (_config.apiKey as string) ?? this.config.apiKey,
      secretKey: (_config.secretKey as string) ?? this.config.secretKey,
      passphrase: (_config.passphrase as string) ?? this.config.passphrase,
      baseUrl: (_config.baseUrl as string) ?? this.config.baseUrl,
    })
  }

  async disconnect(): Promise<void> {
    this.client = undefined
  }

  async availableSymbols(): Promise<SymbolDescriptor[]> {
    if (!this.client) throw new Error('Plugin not connected')
    const instruments = await this.client.getInstruments()
    return instruments.map((inst: { instId: string }) => ({
      exchange: 'OKX',
      base: inst.instId,
    }))
  }

  async fetchHistorical(query: HistoricalQuery): Promise<MarketDataEvent[]> {
    if (!this.client) throw new Error('Plugin not connected')

    if (query.type !== 'candle') {
      throw new Error('不支持的数据类型')
    }

    const instId = parseSymbol(query.symbol)
    const rawRows = await this.client.getCandles({
      instId,
      bar: intervalToOkxBar(query.interval),
      after: query.to,
      before: query.from,
    })

    const candles = okxCandlesToCandles(rawRows, query.interval)
    const now = Date.now()

    return candles.map((candle, i) => ({
      type: 'candle' as const,
      meta: {
        source: 'okx',
        symbol: query.symbol,
        timestamp: Number.parseInt(rawRows[i][0], 10),
        receivedAt: now,
      },
      payload: candle,
    }))
  }

  subscribe(_symbol: string): Observable<MarketDataEvent> {
    throw new Error('暂不支持实时订阅')
  }

  unsubscribe(_symbol: string): void {
  }
}
```

同时更新 `client.ts` 中的 `getInstruments` 返回正确类型（OKX 的 instruments API 返回对象数组，不是数组数组）:

```typescript
// client.ts — 替换 getInstruments 方法
async getInstruments(): Promise<Array<{ instId: string; baseCcy: string; quoteCcy: string; instType: string }>> {
  return this.request('GET', '/api/v5/public/instruments', {
    instType: 'SWAP',
  })
}
```

- [ ] **Step 4: 运行测试确认通过**

```bash
cd packages/market-data-okx-plugin && npx vitest run src/plugin.test.ts
```
预期: PASS

- [ ] **Step 5: 运行全部测试确认没有回归**

```bash
cd packages/market-data-okx-plugin && npx vitest run
```
预期: ALL PASS

- [ ] **Step 6: 提交**

```bash
git add packages/market-data-okx-plugin/src/plugin.test.ts packages/market-data-okx-plugin/src/plugin.ts packages/market-data-okx-plugin/src/client.ts
git commit -m "feat(okx): implement OkxPlugin with candle support"
```

---

### Task 6: 包入口与集成测试

**Files:**
- Create: `packages/market-data-okx-plugin/src/index.ts`
- Create: `packages/market-data-okx-plugin/src/integration.test.ts`

- [ ] **Step 1: 创建入口文件**

```typescript
// index.ts
export { OkxClient } from './client'
export { OkxPlugin } from './plugin'
export type { OkxClientConfig } from './types'
```

- [ ] **Step 2: 编写集成测试**

```typescript
// integration.test.ts
import { describe, it, expect } from 'vitest'
import { OkxPlugin } from './plugin'
import { interval } from '@hon/trading-agents-types'

// 需要环境变量 OKX_API_KEY, OKX_SECRET_KEY, OKX_PASSPHRASE
// 如果未设置则跳过集成测试
const apiKey = process.env.OKX_API_KEY
const secretKey = process.env.OKX_SECRET_KEY
const passphrase = process.env.OKX_PASSPHRASE

describe.runIf(apiKey && secretKey && passphrase)('OkxPlugin Integration', () => {
  it('fetches real candle data from OKX', async () => {
    const plugin = new OkxPlugin({ apiKey: apiKey!, secretKey: secretKey!, passphrase: passphrase! })
    await plugin.connect({})
    const result = await plugin.fetchHistorical({
      type: 'candle',
      symbol: 'OKX:BTC-USDT-SWAP',
      from: Date.now() - 86400000 * 7, // 7 days ago
      to: Date.now(),
      interval: interval('1H'),
    })
    expect(result.length).toBeGreaterThan(0)
    expect(result[0].type).toBe('candle')
  }, 30000) // 30s timeout for real API call
})
```

- [ ] **Step 3: 运行类型检查和构建**

```bash
cd packages/market-data-okx-plugin && npx tsc --noEmit
```
预期: 无错误

```bash
pnpm build
```
预期: BUILD SUCCESS

- [ ] **Step 4: 提交**

```bash
git add packages/market-data-okx-plugin/src/index.ts packages/market-data-okx-plugin/src/integration.test.ts
git commit -m "feat(okx): add package entry point and integration test"
```

---

## 自审清单

**Spec 覆盖：**
- ✅ 符号格式 — Task 3 (parseSymbol)
- ✅ OkxClient — Task 4 (完整 REST 客户端)
- ✅ 数据映射 — Task 3 (okxCandleRowToCandle, intervalToOkxBar)
- ✅ OkxPlugin — Task 5 (DataSourcePlugin 完整实现)
- ✅ 包导出 — Task 6 (index.ts)
- ✅ WebSocket 扩展预留 — Plugin.subscribe() 已预留抛出错误
- ✅ 集成测试 — Task 6 (integration.test.ts)

**占位符检查:** 无 TBD/TODO 或未实现的占位符

**类型一致性:**
- `OkxClientConfig` 在 types.ts 定义，client.ts 和 plugin.ts 一致使用
- `parseSymbol('OKX:BTC-USDT-SWAP')` 在 mapper 和 plugin 中一致
- `intervalToOkxBar()` 返回类型 `string`，OKX bar 使用大写 H/D/W
