# Scanner 多数据源路由 & 限流容错 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复 scanner 的 source 路由丢失和 API 限流崩溃两个问题，让"A股"和"OKX永续合约"都能正常扫描

**架构：**
1. `index.ts` 同时连接 TickFlow 和 OKX 两个插件，通过 `Map<string, DataSourcePlugin>` 管理
2. 两个路由函数根据请求中的 `source` 字段从 Map 中选取对应插件
3. `withRetry` 升级为通用函数，`availableSymbols` 和 `fetchHistorical` 都带指数退避重试
4. `/api/scan-all` 响应新增 `skipped` 字段，部分标的限流不阻塞全流程

**Tech Stack:** Node.js, Fastify, TypeScript, vitest, React

---

### Task 1: 重构 `scanner-service.ts` — 提取通用 `withRetry` + 调整参数

**Files:**
- Modify: `apps/scanner/server/scanner-service.ts`

- [ ] **Step 1: 编写通用 `withRetry` 函数和 `sleep` 工具**

在 `scanner-service.ts` 顶部添加：

```typescript
/** 通用带指数退避的重试工具，仅对 429 响应进行重试 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 5,
): Promise<T> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const isRateLimited = message.includes('429') || /rate.?limit/i.test(message)
      if (isRateLimited && attempt < retries) {
        const delay = 1000 * Math.pow(2, attempt)
        await sleep(delay)
        continue
      }
      throw error
    }
  }
  throw new Error('重试耗尽')
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
```

- [ ] **Step 2: 将 `fetchWithRetry` 改为使用 `withRetry`**

```typescript
async function fetchWithRetry(
  plugin: DataSourcePlugin,
  query: Parameters<DataSourcePlugin['fetchHistorical']>[0],
): Promise<import('@hon/trading-agents-types').MarketDataEvent[]> {
  return withRetry(() => plugin.fetchHistorical(query))
}
```

同时删除旧的 `RETRY_DELAY`、`MAX_RETRIES` 常量（已在 `withRetry` 中内联），保留 `API_DELAY`。

- [ ] **Step 3: 在 `performScan` 尾部调整 `API_DELAY` 使用方式**

将：
```typescript
if (request.symbols.length > 10) {
  await new Promise((resolve) => setTimeout(resolve, API_DELAY))
}
```
改为：
```typescript
// 每扫完一个 symbol 等待，避免触发限流
await sleep(API_DELAY)
```

将 `API_DELAY` 常量从 100 改为 200。

- [ ] **Step 4: 运行现有单元测试确认不破坏逻辑**

```bash
cd apps/scanner && npx vitest run server/scanner-service.test.ts
```
Expected: 4 passed (performScan 的 4 个用例)

- [ ] **Step 5: Commit**

```bash
git add apps/scanner/server/scanner-service.ts
git commit -m "refactor(scanner): extract generic withRetry, increase API delay"
```

---

### Task 2: 更新 `scanner-all-routes.ts` — Map 签名 + source 路由 + `skipped`

**Files:**
- Modify: `apps/scanner/server/scanner-all-routes.ts`

- [ ] **Step 1: 修改函数签名和内部逻辑**

```typescript
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'
import type { FastifyInstance } from 'fastify'
import { performScan, withRetry } from './scanner-service'
import type { SymbolDescriptor } from '@hon/trading-agents-types'
import type { ScanRuleConfig } from './types'

interface ScanAllRequest {
  source: string
  interval?: string
  from?: number
  to?: number
  rules: ScanRuleConfig[]
}

function descriptorToSymbol(desc: SymbolDescriptor): string {
  return desc.quote
    ? `${desc.exchange}:${desc.base}/${desc.quote}`
    : `${desc.exchange}:${desc.base}`
}

export async function registerScannerAllRoutes(
  app: FastifyInstance,
  plugins: Map<string, DataSourcePlugin>,
): Promise<void> {
  app.post<{ Body: ScanAllRequest }>('/api/scan-all', async (request, reply) => {
    const { source } = request.body

    const plugin = plugins.get(source)
    if (!plugin) {
      return reply.status(503).send({ error: `数据源 "${source}" 未连接或不存在` })
    }

    const {
      interval = '1d',
      from = Date.now() - 90 * 86_400_000,
      to = Date.now(),
      rules,
    } = request.body as ScanAllRequest

    if (!rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段: rules' })
    }

    if (typeof interval !== 'string' || typeof from !== 'number' || typeof to !== 'number') {
      return reply.status(400).send({ error: '参数类型错误' })
    }

    try {
      // availableSymbols 也可能被限流，加上重试
      const descriptors = await withRetry(() => plugin.availableSymbols())
      const symbols = descriptors.map(descriptorToSymbol)

      const result = await performScan(plugin, { symbols, interval, from, to, rules })
      return reply.send(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : '全市场扫描执行失败'
      return reply.status(500).send({ error: message })
    }
  })
}
```

核心变化：
- 签名：`plugin?: DataSourcePlugin` → `plugins: Map<string, DataSourcePlugin>`
- 第 2 行新增 `const { source } = request.body`
- 用 `plugins.get(source)` 查找对应插件
- 找不到返回 503 `数据源 "${source}" 未连接或不存在`

- [ ] **Step 2: 在 `performScan` 中增加 skipped 计数逻辑**

`performScan` 遍历每个 symbol 时，如果 `fetchHistorical` 重试 5 次仍 429，跳过该 symbol 并计数：

修改 `scanner-service.ts` 的 `performScan` 函数签名为：

```typescript
export async function performScan(
  plugin: DataSourcePlugin,
  request: Pick<ScanRequest, 'symbols' | 'interval' | 'from' | 'to' | 'rules'>,
): Promise<ScanResponse> {
  const matched: MatchedSymbol[] = []
  let skipped = 0

  for (const symbol of request.symbols) {
    let events: import('@hon/trading-agents-types').MarketDataEvent[]
    try {
      events = await fetchWithRetry(plugin, {
        type: 'candle',
        symbol,
        interval: request.interval as Interval,
        from: request.from,
        to: request.to,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (message.includes('429') || /rate.?limit/i.test(message)) {
        skipped++
        continue  // 跳过该 symbol，继续下一个
      }
      throw error  // 非限流错误仍然抛出
    }

    await sleep(API_DELAY)

    const candles = events.map((e) => e.payload as Candle)
    // ... 规则执行逻辑不变 ...
  }

  return { matched, skipped: skipped > 0 ? skipped : undefined }
}
```

以及更新 `types.ts` 中的 `ScanResponse` 接口：

```typescript
export interface ScanResponse {
  matched: MatchedSymbol[]
  skipped?: number
}
```

- [ ] **Step 3: 运行现有测试确认不破坏**

```bash
cd apps/scanner && npx vitest run server/scanner-all-routes.test.ts
```
Expected: 5 passed（需先跳过 `should return 503` 用例——下一任务再修复）

- [ ] **Step 4: Commit**

```bash
git add apps/scanner/server/scanner-all-routes.ts apps/scanner/server/scanner-service.ts apps/scanner/server/types.ts
git commit -m "feat(scanner): add source routing in scan-all, track skipped symbols"
```

---

### Task 3: 更新 `scanner-routes.ts` — Map 签名 + source 路由

**Files:**
- Modify: `apps/scanner/server/scanner-routes.ts`

- [ ] **Step 1: 修改函数签名和内部逻辑**

```typescript
export async function registerScannerRoutes(
  app: FastifyInstance,
  plugins: Map<string, DataSourcePlugin>,
): Promise<void> {
  app.post<{ Body: ScanRequest }>('/scan', async (request, reply) => {
    const { source } = request.body

    const plugin = plugins.get(source)
    if (!plugin) {
      return reply.status(503).send({ error: `数据源 "${source}" 未连接或不存在` })
    }

    const { symbols, interval, from, to, rules } = request.body

    if (!symbols?.length || typeof from !== 'number' || typeof to !== 'number' || !interval || !rules?.length) {
      return reply.status(400).send({ error: '缺少必要字段' })
    }

    try {
      const result = await performScan(plugin, { symbols, interval, from, to, rules })
      return reply.send(result)
    } catch (error) {
      const message = error instanceof Error ? error.message : '扫描执行失败'
      return reply.status(500).send({ error: message })
    }
  })
}
```

核心变化：
- 签名：`plugin?: DataSourcePlugin` → `plugins: Map<string, DataSourcePlugin>`
- 用 `plugins.get(source)` 查找插件
- 之前的 `if (!plugin)` 逻辑移到 `if (!plugins.get(source))` 判断

- [ ] **Step 2: 运行现有测试确认**

```bash
cd apps/scanner && npx vitest run server/scanner-routes.test.ts
```
Expected: 部分失败（函数签名变了），下个任务修复

- [ ] **Step 3: Commit**

```bash
git add apps/scanner/server/scanner-routes.ts
git commit -m "feat(scanner): add source routing in /scan route"
```

---

### Task 4: 更新 `index.ts` — 同时连接双插件 + 传 Map

**Files:**
- Modify: `apps/scanner/server/index.ts`

- [ ] **Step 1: 改为同时连接两个插件**

```typescript
const plugins = new Map<string, DataSourcePlugin>()

if (process.env.TICKFLOW_API_KEY) {
  try {
    const p = new TickFlowPlugin({ apiKey: process.env.TICKFLOW_API_KEY })
    await p.connect({})
    plugins.set('tickflow', p)
    app.log.info('✓ tickflow 数据源已连接')
  } catch (e) {
    app.log.warn({ err: (e as Error).message }, '✗ tickflow 数据源连接失败')
  }
}

if (process.env.OKX_API_KEY) {
  try {
    const p = new OkxPlugin({
      apiKey: process.env.OKX_API_KEY,
      secretKey: process.env.OKX_SECRET_KEY ?? '',
      passphrase: process.env.OKX_PASSPHRASE ?? '',
    })
    await p.connect({})
    plugins.set('okx', p)
    app.log.info('✓ okx 数据源已连接')
  } catch (e) {
    app.log.warn({ err: (e as Error).message }, '✗ okx 数据源连接失败')
  }
}

if (plugins.size === 0) {
  app.log.warn('所有数据源均未连接，POST /scan 将返回 503')
}

// 不再需要 plugin 变量
await registerScannerRoutes(app, plugins)
await registerScannerAllRoutes(app, plugins)
```

同时删除原来第 28-58 行的单插件连接逻辑以及 `plugin` 变量。

- [ ] **Step 2: 修改最后的日志**

将：
```typescript
app.log.info(plugin ? 'POST /scan → TickFlow A 股数据' : 'POST /scan → 503 (无数据源)')
```
改为：
```typescript
const sources = plugins.size > 0 ? [...plugins.keys()].join(', ') : '无'
app.log.info(`POST /scan → 数据源: ${sources}`)
```

- [ ] **Step 3: TypeScript 类型检查**

```bash
cd apps/scanner && npx tsc --noEmit
```
Expected: 无类型错误

- [ ] **Step 4: Commit**

```bash
git add apps/scanner/server/index.ts
git commit -m "feat(scanner): connect both tickflow and okx plugins simultaneously"
```

---

### Task 5: 更新 `scanner-routes.test.ts` — 同步 Map 签名

**Files:**
- Modify: `apps/scanner/server/scanner-routes.test.ts`

- [ ] **Step 1: 更新 `buildApp` 辅助函数**

将：
```typescript
async function buildApp(plugin: DataSourcePlugin = mockPlugin) {
```
改为：
```typescript
async function buildApp(plugins?: Map<string, DataSourcePlugin>) {
  const map = plugins ?? new Map(Object.entries({ test: mockPlugin }))
  const app = Fastify()
  await registerScannerRoutes(app, map)
  await app.ready()
  return app
}
```

所有测试用例中 `buildApp()` 和 `buildApp(brokenPlugin)` 需要改为 `buildApp()` 和 `buildApp(new Map([['test', brokenPlugin]]))`。

- [ ] **Step 2: 更新 `should return 503 when no plugin is provided` 用例**

原来测试不传 plugin，现在应该传一个空 Map：

```typescript
it('should return 503 when source not found', async () => {
  const app = Fastify()
  await registerScannerRoutes(app, new Map())  // 空 Map
  await app.ready()

  const response = await app.inject({
    method: 'POST',
    url: '/scan',
    payload: {
      source: 'unknown',
      symbols: ['TEST:BTC'],
      interval: '1h',
      from: 1000,
      to: 2000,
      rules: [{ type: 'volume_spike', params: { threshold: 2.0 } }],
    },
  })

  expect(response.statusCode).toBe(503)

  await app.close()
})
```

- [ ] **Step 3: 运行测试**

```bash
cd apps/scanner && npx vitest run server/scanner-routes.test.ts
```
Expected: 5 passed

- [ ] **Step 4: Commit**

```bash
git add apps/scanner/server/scanner-routes.test.ts
git commit -m "test(scanner): update scanner-routes tests for Map-based plugin routing"
```

---

### Task 6: 更新 `scanner-all-routes.test.ts` — 补充 source 路由用例

**Files:**
- Modify: `apps/scanner/server/scanner-all-routes.test.ts`

- [ ] **Step 1: 更新 `buildApp` 辅助函数**

```typescript
async function buildApp(plugins?: Map<string, DataSourcePlugin>) {
  const map = plugins ?? new Map(Object.entries({ test: mockPlugin }))
  const app = Fastify()
  await registerScannerAllRoutes(app, map)
  await app.ready()
  return app
}
```

所有测试用例中的 `buildApp()` 更新；`buildApp(brokenPlugin)` 改为 `buildApp(new Map([['test', brokenPlugin]]))`。

- [ ] **Step 2: 新增 `should return 503 when source not found` 测试用例**

在 `POST /api/scan-all` describe 块中新增：

```typescript
it('should return 503 when source not found in plugins map', async () => {
  const app = Fastify()
  await registerScannerAllRoutes(app, new Map())  // 空 Map
  await app.ready()

  const res = await app.inject({
    method: 'POST',
    url: '/api/scan-all',
    payload: {
      source: 'nonexistent',
      rules: [{ type: 'volume_spike', params: {} }],
    },
  })

  expect(res.statusCode).toBe(503)
  const body = JSON.parse(res.body)
  expect(body.error).toContain('nonexistent')

  await app.close()
})
```

- [ ] **Step 3: 将原来的 `should return 503 when no plugin is provided` 改为 `should return 503 when source is empty string`**

```typescript
it('should return 503 when source is empty string', async () => {
  const app = Fastify()
  await registerScannerAllRoutes(app, new Map())
  await app.ready()

  const res = await app.inject({
    method: 'POST',
    url: '/api/scan-all',
    payload: {
      source: '',
      rules: [{ type: 'volume_spike', params: {} }],
    },
  })

  expect(res.statusCode).toBe(503)

  await app.close()
})
```

- [ ] **Step 4: 在 mock 的 `availableSymbols` 中增加 skipped 场景用例（可选）**

在现有 `should return 200 with matched symbols` 用例中验证 `availableSymbols` 被调用，并且响应结构符合预期：

```typescript
it('should return 200 with matched symbols', async () => {
  const app = await buildApp()

  const res = await app.inject({
    method: 'POST',
    url: '/api/scan-all',
    payload: {
      source: 'test',
      rules: [{ type: 'volume_spike', params: { threshold: 2.0, window: 5 } }],
    },
  })

  expect(res.statusCode).toBe(200)
  const body = JSON.parse(res.body)
  expect(body).toHaveProperty('matched')
  expect(Array.isArray(body.matched)).toBe(true)
  // skipped 为 undefined（mock 全部成功）
  expect(body.skipped).toBeUndefined()

  expect(mockPlugin.availableSymbols).toHaveBeenCalled()
  expect(mockPlugin.fetchHistorical).toHaveBeenCalledTimes(2)

  await app.close()
})
```

- [ ] **Step 5: 运行测试**

```bash
cd apps/scanner && npx vitest run server/scanner-all-routes.test.ts
```
Expected: 6 passed（原有 4 个 + 新增 2 个）

- [ ] **Step 6: Commit**

```bash
git add apps/scanner/server/scanner-all-routes.test.ts
git commit -m "test(scanner): update scan-all tests for Map-based routing, add source-not-found case"
```

---

### Task 7: 更新 e2e 集成测试 — 改为测 `/api/scan-all`

**Files:**
- Modify: `apps/scanner/server/scanner.integration.test.ts`

- [ ] **Step 1: 重写集成测试**

```typescript
import { config } from 'dotenv'
config({ path: '../../.env' })

import { describe, expect, it } from 'vitest'
import { registry } from '@hon/trading-agents/market-data'
import { TickFlowPlugin } from '@hon/trading-agents/market-data-tickflow-plugin'
import Fastify from 'fastify'
import { registerScannerAllRoutes } from './scanner-all-routes'
import './rules'
import type { DataSourcePlugin } from '@hon/trading-agents/market-data'

const skip = process.env.SKIP_INTEGRATION === '1'

describe.runIf(!skip)('POST /api/scan-all integration', () => {
  it('should scan with tickflow plugin and return results', async () => {
    if (!registry.availablePlugins().includes('tickflow')) {
      const tf = new TickFlowPlugin({ apiKey: process.env.TICKFLOW_API_KEY })
      registry.register('tickflow', tf)
    }

    const plugin = registry.create('tickflow', {}) as DataSourcePlugin
    await plugin.connect({ apiKey: process.env.TICKFLOW_API_KEY })

    const plugins = new Map<string, DataSourcePlugin>([['tickflow', plugin]])
    const app = Fastify()
    await registerScannerAllRoutes(app, plugins)
    await app.ready()

    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/scan-all',
        payload: {
          source: 'tickflow',
          rules: [{ type: 'volume_spike', params: { threshold: 1.5, window: 10 } }],
        },
      })

      // 能连上 API 就算成功（即使扫不到匹配）
      expect(response.statusCode).toBe(200)
      const body = JSON.parse(response.body)
      expect(body).toHaveProperty('matched')
      expect(Array.isArray(body.matched)).toBe(true)
    } finally {
      await plugin.disconnect()
      await app.close()
    }
  }, 30000)

  it('should return 503 for unknown source', async () => {
    const plugins = new Map<string, DataSourcePlugin>()
    const app = Fastify()
    await registerScannerAllRoutes(app, plugins)
    await app.ready()

    const response = await app.inject({
      method: 'POST',
      url: '/api/scan-all',
      payload: {
        source: 'nonexistent',
        rules: [{ type: 'volume_spike', params: {} }],
      },
    })

    expect(response.statusCode).toBe(503)
    await app.close()
  })
})
```

- [ ] **Step 2: 运行 e2e 测试**

```bash
cd apps/scanner && npx vitest run server/scanner.integration.test.ts --config=server/../vitest.e2e.config.ts
```
Expected: 2 passed（或在无 API key 时 1 pass 1 skip）

实际运行时使用临时 e2e config（如果还没有）：
```bash
# 创建临时 vitest.e2e.config.ts
echo "import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: { include: ['server/**/*.integration.test.ts'] },
})" > apps/scanner/vitest.e2e.config.ts

# 运行
cd apps/scanner && TICKFLOW_API_KEY=tk_41e5f3de1fa64573ac952a1dfcdb1ebd npx vitest run --config vitest.e2e.config.ts --reporter verbose

# 清理
rm apps/scanner/vitest.e2e.config.ts
```

- [ ] **Step 3: Commit**

```bash
git add apps/scanner/server/scanner.integration.test.ts
git commit -m "test(scanner): update e2e test to cover /api/scan-all with source routing"
```

---

### Task 8: 前端展示 `skipped` 提示

**Files:**
- Modify: `apps/scanner/web/src/types.ts`
- Modify: `apps/scanner/web/src/App.tsx`
- Modify: `apps/scanner/web/src/components/ScanResult.tsx`
- Modify: `apps/scanner/web/src/components/ScanResult.test.tsx`

- [ ] **Step 1: 扩展前端 `ScanResponse` 类型**

```typescript
// web/src/types.ts — ScanResponse 新增 skipped 字段
export interface ScanResponse {
  matched: MatchedSymbol[]
  skipped?: number
}
```

- [ ] **Step 2: 修改 `App.tsx` 捕获 skipped**

新增状态：
```typescript
const [skipped, setSkipped] = useState<number | undefined>(undefined)
```

修改 `handleScan`：
```typescript
const handleScan = async () => {
  if (!selectedRule) return
  setScanning(true)
  setError(null)
  setMatched([])
  setSkipped(undefined)
  try {
    const result = await scanAll({ source, ruleType: selectedRule })
    setMatched(result.matched)
    if (result.skipped) setSkipped(result.skipped)
  } catch (e) {
    setError(e instanceof Error ? e.message : '扫描失败')
  } finally {
    setScanning(false)
  }
}
```

- [ ] **Step 3: 修改 `ScanResult` 组件**

Props 增加 `skipped`：
```typescript
interface Props {
  matched: MatchedSymbol[]
  scanning: boolean
  error: string | null
  skipped?: number
}
```

在结果列表下方（matched 有值时）显示提示：
```typescript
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
    {skipped != null && skipped > 0 && (
      <div className="skipped-hint">
        ⚠️ 因 API 限流，{skipped} 只标的未完成扫描
      </div>
    )}
  </div>
)
```

- [ ] **Step 4: 更新 `App.tsx` 传递 skipped**

```typescript
<ScanResult matched={matched} scanning={scanning} error={error} skipped={skipped} />
```

- [ ] **Step 5: 更新 `ScanResult.test.tsx` 覆盖 skipped 场景**

在 `describe('ScanResult')` 中新增用例：

```typescript
it('有 skipped 时显示限流提示', () => {
  render(
    <ScanResult matched={mockMatched} scanning={false} error={null} skipped={5} />,
  )
  expect(screen.getByText(/5 只标的未完成扫描/)).toBeInTheDocument()
})
```

另外已有测试中 `ScanResult` 的 props 也需要加上 `skipped`（或保持 `undefined` 兼容），因 `skipped` 为可选 prop，已有测试无需修改。

- [ ] **Step 6: 运行前端测试**

```bash
cd apps/scanner && npx vitest run web
```
Expected: 原有测试全部通过 + 新增 1 个 skipped 场景通过

- [ ] **Step 7: Commit**

```bash
git add apps/scanner/web/src/types.ts apps/scanner/web/src/App.tsx apps/scanner/web/src/components/ScanResult.tsx apps/scanner/web/src/components/ScanResult.test.tsx
git commit -m "feat(scanner-ui): show skipped hint when rate-limited symbols are dropped"
```

---

### Task 9: 最终验证 — 运行全部测试

**Files:** N/A

- [ ] **Step 1: 运行所有 server 单元测试**

```bash
cd apps/scanner && npx vitest run server/ --reporter verbose
```
Expected: 所有 server 单元测试通过

- [ ] **Step 2: 运行所有 web 单元测试**

```bash
cd apps/scanner && npx vitest run web/ --reporter verbose
```
Expected: 所有 web 测试通过

- [ ] **Step 3: 运行 e2e 集成测试**

```bash
# 创建临时 e2e config
echo "import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: { include: ['server/**/*.integration.test.ts'] },
})" > apps/scanner/vitest.e2e.config.ts

cd apps/scanner && TICKFLOW_API_KEY=tk_41e5f3de1fa64573ac952a1dfcdb1ebd npx vitest run --config vitest.e2e.config.ts --reporter verbose

rm apps/scanner/vitest.e2e.config.ts
```
Expected: Integration tests pass

- [ ] **Step 4: TypeScript 类型检查**

```bash
cd apps/scanner && npx tsc --noEmit
```
Expected: 无类型错误

- [ ] **Step 5: Commit（如果没有其他改动）**

```bash
git add -A && git commit -m "chore: final verification — all tests passing"
```
