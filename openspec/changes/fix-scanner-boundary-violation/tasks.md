# 实施任务：修复 Scanner 边界违规

## 任务总览

| 模块 | 改动类型 | 涉及文件 |
|------|---------|---------|
| ai-orchestrator | 新增路由 | `src/ai-orchestrator/server/src/routes/market.ts` |
| ai-orchestrator | 注册路由 | `src/ai-orchestrator/server/src/index.ts` |
| apps/scanner/server | 新增 client | `src/apps/scanner/server/src/orchestrator-client.ts` |
| apps/scanner/server | 修改 | `scanner-all-routes.ts` |
| apps/scanner/server | 修改 | `index.ts` |
| apps/scanner/server | 修改 | `scanner-all-routes.test.ts` |
| apps/scanner/server | 删除 | `scanner.integration.test.ts` |
| apps/scanner | 修改 | `package.json` |
| ai-orchestrator | 新增测试 | `src/ai-orchestrator/server/src/routes/market.test.ts` |

---

## 1. 在 ai-orchestrator 新增市场标的查询路由

**上下文**：在 `src/ai-orchestrator/server/src/routes/` 下新建 `market.ts`，暴露 `GET /api/v1/market/symbols?source=<string>`。

该路由使用 orchestrator 已有的 `getDb()` 获取 PgWriter 的 `sql` 连接，直接查询 `kline_crypto` 表（crypto 数据源）和 `kline_a` 表（A 股数据源）。

```ts
// src/ai-orchestrator/server/src/routes/market.ts
import type { FastifyInstance } from 'fastify'
import { getDb } from '../index'

/**
 * 注册市场数据查询路由到编排层 Fastify 实例。
 *
 * - GET /api/v1/market/symbols?source=<string>
 *
 * @param app - Fastify 实例
 */
export async function registerMarketRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { source?: string } }>('/api/v1/market/symbols', async (request, reply) => {
    const { source } = request.query

    if (!source) {
      return reply.status(400).send({ error: '缺少必填参数: source' })
    }

    const db = getDb()
    if (!db) {
      return reply.status(503).send({ error: '数据库未初始化' })
    }

    try {
      const sql = (db as any).getSql?.() ?? (db as any).sql
      if (!sql) {
        return reply.status(503).send({ error: '数据库连接不可用' })
      }

      // 查询 kline_crypto（crypto 数据源）和 kline_a（A 股数据源）
      const results: Array<{ exchange: string; symbol: string }> = []

      // crypto: source 作为 exchange 过滤
      const crypto = await sql`SELECT DISTINCT exchange, symbol FROM kline_crypto WHERE exchange = ${source}`
      for (const r of crypto as Array<{ exchange: string; symbol: string }>) {
        results.push({ exchange: r.exchange, symbol: r.symbol })
      }

      // a-stock: source 作为 data_source 过滤
      const aStock = await sql`SELECT DISTINCT instrument_id FROM kline_a WHERE data_source = ${source}`
      for (const r of aStock as Array<{ instrument_id: string }>) {
        results.push({ exchange: source, symbol: r.instrument_id })
      }

      return reply.send({ symbols: results })
    } catch (error) {
      const message = error instanceof Error ? error.message : '查询失败'
      return reply.status(500).send({ error: `数据库查询失败: ${message}` })
    }
  })
}
```

**在 index.ts 注册路由**：
在 `src/ai-orchestrator/server/src/index.ts` 中，在已有路由注册之后添加：

```ts
import { registerMarketRoutes } from './routes/market'

// 在 registerAuthRoutes 之后
await registerMarketRoutes(app)
app.log.info('市场数据路由已注册')
```

**验证方法**：
```bash
# Type check
cd src/ai-orchestrator && pnpm typecheck 2>&1 | tail -5
```

---

## 2. 在 scanner 创建 orchestrator-client.ts

**上下文**：在 `src/apps/scanner/server/` 下新建 `orchestrator-client.ts`，封装对 orchestrator `GET /api/v1/market/symbols` 的调用。

该 client 从环境变量 `ORCHESTRATOR_URL` 获取 orchestrator 地址（默认 `http://localhost:4000`），提供 `getAvailableSymbols(source)` 函数。

```ts
// src/apps/scanner/server/orchestrator-client.ts
const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:4000'

export interface SymbolDescriptor {
  exchange: string
  base: string
  quote?: string
  suffix?: string
}

/**
 * 通过 ai-orchestrator 获取指定数据源的可用标的列表。
 *
 * @param source - 数据源 ID，如 'OKX'、'TICKFLOW'、'PYTDX'
 * @returns SymbolDescriptor 数组
 * @throws {Error} 当 orchestrator 返回非 200 状态时抛出异常
 */
export async function getAvailableSymbols(source: string): Promise<SymbolDescriptor[]> {
  const url = `${ORCHESTRATOR_URL}/api/v1/market/symbols?source=${encodeURIComponent(source)}`
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`Orchestrator 返回错误: ${response.status} ${response.statusText}`)
  }

  const data = await response.json() as { symbols: Array<{ exchange: string; symbol: string }> }
  return data.symbols.map(s => ({
    exchange: s.exchange,
    base: s.symbol,
  }))
}
```

**验证方法**：
```bash
cd src/apps/scanner && pnpm typecheck 2>&1 | tail -5
```

---

## 3. 修改 scanner-all-routes.ts

**上下文**：将 `store.getAvailableSymbols({ source })` 替换为 `getAvailableSymbols(source)`（新创建的 orchestrator client 函数）。

需要改动两处：`POST /api/scan-all` 和 `POST /api/scan-all/stream`。

**修改 scanner-all-routes.ts**：

1. 替换顶部 import：
   - 移除 `import type { PgDataStore } from '@hon/edgeloop/market-data'`
   - 添加 `import { getAvailableSymbols } from './orchestrator-client'`

2. 修改函数签名和内部调用：

```ts
export async function registerScannerAllRoutes(
  app: FastifyInstance,
): Promise<void> {
  // ... 路由注册代码
```

3. 在 `POST /api/scan-all` 中将：
```ts
const descriptors = await store.getAvailableSymbols({ source })
```
替换为：
```ts
const descriptors = await getAvailableSymbols(source)
```

4. 在 `POST /api/scan-all/stream` 中将两处：
```ts
descriptors = await store.getAvailableSymbols({ source })
```
替换为：
```ts
descriptors = await getAvailableSymbols(source)
```

5. 移除函数参数中的 `store: PgDataStore`
6. 移除 TypeScript 注释中的 store 类型引用

**验证方法**：
```bash
cd src/apps/scanner && pnpm typecheck 2>&1 | tail -5
```

---

## 4. 修改 scanner/index.ts

**上下文**：移除 `PgDataStore` 初始化和 `registerScannerAllRoutes` 的 store 参数传递。

**修改 index.ts**：

1. 移除 import: `import { PgDataStore } from '@hon/edgeloop/market-data'`
2. 移除 PgDataStore 初始化代码块（第 34-42 行）：
   ```ts
   // 删掉以下全部：
   // PgDataStore 仅用于 getAvailableSymbols...
   // let store: PgDataStore | undefined
   // const pgUrl = ...
   // try { store = new PgDataStore(pgUrl) ... } catch { ... }
   ```
3. 将：
   ```ts
   if (store) {
     await registerScannerAllRoutes(app, store)
   }
   ```
   替换为：
   ```ts
   await registerScannerAllRoutes(app)
   ```

**验证方法**：
```bash
cd src/apps/scanner && pnpm typecheck 2>&1 | tail -5
```

---

## 5. 修改 scanner-all-routes.test.ts

**上下文**：测试不再需要 mock `PgDataStore`，改为 mock `orchestrator-client` 中的 `getAvailableSymbols`。移除 `PgDataStore` 类型 import，移除 `mockStore` 对象。

**修改 scanner-all-routes.test.ts**：

1. 移除 `import type { PgDataStore } from '@hon/edgeloop/market-data'`
2. mock `orchestrator-client` 模块：
```ts
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { registerScannerAllRoutes } from './scanner-all-routes'

// Mock orchestrator-client
vi.mock('./orchestrator-client', () => ({
  getAvailableSymbols: vi.fn().mockResolvedValue([
    { exchange: 'TEST', base: 'SYM1' },
    { exchange: 'TEST', base: 'SYM2' },
  ]),
}))
```
3. 移除 `mockStore` 定义
4. 修改 `buildApp` 函数：
   ```ts
   async function buildApp() {
     const app = Fastify()
     await registerScannerAllRoutes(app)
     await app.ready()
     return app
   }
   ```

**验证方法**：
```bash
cd src/apps/scanner && pnpm test 2>&1 | tail -20
```

---

## 6. 删除 scanner.integration.test.ts

**上下文**：该集成测试使用已废弃的 `LocalDataStore`（DuckDB），且已在 PG 迁移后无实际用途。直接删除。

```bash
rm src/apps/scanner/server/scanner.integration.test.ts
```

**验证方法**：
```bash
cd src/apps/scanner && pnpm test 2>&1 | tail -10
```

---

## 7. 更新 scanner/package.json

**上下文**：移除 `@hon/edgeloop/market-data` 依赖。

从 `src/apps/scanner/package.json` 的 `dependencies` 中删除：
```json
"@hon/edgeloop/market-data": "workspace:*",
```

**验证方法**：
```bash
cd src/apps/scanner && pnpm install 2>&1 | tail -5 && pnpm typecheck 2>&1 | tail -5
```

---

## 8. 为 orchestrator 新增路由测试

**上下文**：为 `GET /api/v1/market/symbols` 编写单元测试，遵循 orchestrator 现有的测试模式（参考 `admin.test.ts`）。

**新建 `src/ai-orchestrator/server/src/routes/market.test.ts`**：

```ts
import Fastify from 'fastify'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

// Mock getDb
const mockSql = {
  unsafe: vi.fn(),
}
const mockDb = {
  getSql: () => mockSql,
  initialize: vi.fn(),
  close: vi.fn(),
}

vi.mock('../index', () => ({
  getDb: vi.fn(() => mockDb),
}))

import { getDb } from '../index'
import { registerMarketRoutes } from './market'

describe('GET /api/v1/market/symbols', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  async function buildApp() {
    const app = Fastify()
    await registerMarketRoutes(app)
    await app.ready()
    return app
  }

  it('缺少 source 参数时返回 400', async () => {
    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols',
    })
    expect(res.statusCode).toBe(400)
    const body = JSON.parse(res.body)
    expect(body.error).toContain('source')
    await app.close()
  })

  it('数据库不可用时返回 503', async () => {
    vi.mocked(getDb).mockReturnValueOnce(undefined)
    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols?source=OKX',
    })
    expect(res.statusCode).toBe(503)
    await app.close()
  })

  it('成功查询返回标的列表', async () => {
    mockSql.unsafe = vi.fn()
    // kline_crypto returns rows
    mockSql[Symbol.for('nodejs.util.inspect.custom')] = undefined

    // Mock the tagged template literal behavior for kline_crypto query
    const mockCryptoResult = [
      { exchange: 'OKX', symbol: 'BTC-USDT-SWAP' },
      { exchange: 'OKX', symbol: 'ETH-USDT-SWAP' },
    ]
    const mockAStockResult = [
      { instrument_id: '600519' },
      { instrument_id: '000001' },
    ]

    // Override getDb to return a db with mock sql
    const mockSqlFn = vi.fn()
    mockSqlFn.mockResolvedValueOnce(mockCryptoResult)  // first call -> kline_crypto
    mockSqlFn.mockResolvedValueOnce(mockAStockResult)  // second call -> kline_a

    const mockDbWithSql = {
      getSql: () => mockSqlFn,
    }
    vi.mocked(getDb).mockReturnValue(mockDbWithSql as any)

    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols?source=OKX',
    })
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.body)
    expect(body).toHaveProperty('symbols')
    expect(body.symbols).toHaveLength(4)
    expect(body.symbols[0]).toEqual({ exchange: 'OKX', symbol: 'BTC-USDT-SWAP' })
    await app.close()
  })

  it('数据库查询抛出异常时返回 500', async () => {
    const mockSqlFn = vi.fn().mockRejectedValue(new Error('connection lost'))
    const mockDbWithSql = { getSql: () => mockSqlFn }
    vi.mocked(getDb).mockReturnValue(mockDbWithSql as any)

    const app = await buildApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/market/symbols?source=OKX',
    })
    expect(res.statusCode).toBe(500)
    await app.close()
  })
})
```

**验证方法**：
```bash
cd src/ai-orchestrator && pnpm test -- --run 2>&1 | tail -20
```

---

## 9. 最终验证

**自检清单**：
- [x] 所有 import 已更新，无对 `@hon/edgeloop/market-data` 的引用残留
- [x] scanner 的 `scanner-all-routes.ts` 不再 import `PgDataStore` 类型
- [x] scanner 的 `index.ts` 不再初始化 `PgDataStore`
- [x] `scanner.integration.test.ts` 已删除
- [x] `scanner/package.json` 中 `@hon/edgeloop/market-data` 依赖已移除
- [x] orchestrator 新增 `GET /api/v1/market/symbols` 路由
- [x] orchestrator 新增路由测试覆盖 4 个场景

```bash
# 最终验证：全量类型检查
pnpm -r typecheck 2>&1 | tail -10

# 最终验证：受影响模块测试
cd src/apps/scanner && pnpm test 2>&1 | tail -10
cd src/ai-orchestrator && pnpm test -- --run 2>&1 | tail -10
```
