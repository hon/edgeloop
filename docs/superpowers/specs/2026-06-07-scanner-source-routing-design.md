# Scanner 多数据源路由 & 限流容错设计

## 概述

修复 scanner 两个导致功能不可用的 bug：

1. **source 路由丢失** — 前端选择"A股"/"OKX永续合约"在服务端被忽略，始终使用 TickFlow
2. **API 限流崩溃** — `/api/scan-all` 拉取全市场标的时触发 TickFlow 429，且重试策略不够健壮

## 改动清单

| # | 文件 | 改动 |
|---|------|------|
| 1 | `apps/scanner/server/index.ts` | 同时连接 TickFlow 和 OKX，用 `Map` 管理 |
| 2 | `apps/scanner/server/scanner-routes.ts` | 签名改为 `Map`，从 `source` 字段选插件 |
| 3 | `apps/scanner/server/scanner-all-routes.ts` | 同上 + 响应新增 `skipped` 字段 |
| 4 | `apps/scanner/server/scanner-service.ts` | 增强 `fetchWithRetry` 退避策略，`availableSymbols` 加重试 |
| 5 | `apps/scanner/web/src/api/scan.ts` | 无改动（前端已传 source） |
| 6 | `apps/scanner/web/src/components/ScanResult.tsx` | 展示 `skipped` 提示 |
| 7 | `apps/scanner/server/scanner.integration.test.ts` | 改为测 `/api/scan-all`，覆盖真实 source 路由 |
| 8 | `apps/scanner/server/scanner-all-routes.test.ts` | 补充 source 路由的测试用例 |
| 9 | `apps/scanner/server/scanner-routes.test.ts` | 同步更新签名 |

## 详细设计

### 1. 数据源管理

**`index.ts`** — 从"优先连一个"改为"同时连所有"：

```typescript
const plugins = new Map<string, DataSourcePlugin>()

// TickFlow
if (process.env.TICKFLOW_API_KEY) {
  const p = new TickFlowPlugin({ apiKey: process.env.TICKFLOW_API_KEY })
  await p.connect({})
  plugins.set('tickflow', p)
  app.log.info('✓ tickflow 数据源已连接')
}

// OKX
if (process.env.OKX_API_KEY) {
  const p = new OkxPlugin({
    apiKey: process.env.OKX_API_KEY,
    secretKey: process.env.OKX_SECRET_KEY ?? '',
    passphrase: process.env.OKX_PASSPHRASE ?? '',
  })
  await p.connect({})
  plugins.set('okx', p)
  app.log.info('✓ okx 数据源已连接')
}

if (plugins.size === 0) {
  app.log.warn('所有数据源均未连接，POST /scan 将返回 503')
}

await registerScannerRoutes(app, plugins)
await registerScannerAllRoutes(app, plugins)
```

### 2. Source 路由

两个路由函数签名统一改为：

```typescript
function registerScannerRoutes(app: FastifyInstance, plugins: Map<string, DataSourcePlugin>)
function registerScannerAllRoutes(app: FastifyInstance, plugins: Map<string, DataSourcePlugin>)
```

内部逻辑：

```typescript
const { source } = request.body
const plugin = plugins.get(source)
if (!plugin) {
  return reply.status(503).send({ error: `数据源 "${source}" 未连接或不存在` })
}
```

### 3. 限流重试策略

**`scanner-service.ts` — 参数调整：**

| 参数 | 旧值 | 新值 |
|------|------|------|
| `MAX_RETRIES` | 3 | 5 |
| `RETRY_DELAY` | 1000 (固定) | `1000 * Math.pow(2, attempt)` → 1s, 2s, 4s, 8s, 16s |
| `API_DELAY` | 100ms | 200ms (单只)，全市场扫描每 50 只暂停 3s |

**`fetchWithRetry` 改为通用函数：**

```typescript
async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 5,
): Promise<T> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      const msg = error instanceof Error ? error.message : ''
      const isRateLimited = msg.includes('429') || /rate.?limit/i.test(msg)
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
```

这样 `availableSymbols()` 和 `fetchHistorical()` 都可以复用。

### 4. 部分跳过机制

全市场扫描中，某只标的连续重试 5 次仍 429，**跳过它继续运行**，不阻塞全流程。

```typescript
interface ScanAllResponse {
  matched: MatchedSymbol[]
  skipped?: number  // 因限流跳过的数量
}
```

### 5. 测试覆盖

**集成测试修改：**

- 端点从 `POST /scan` 改为 `POST /api/scan-all`
- 验证 source 路由（传 `source: 'tickflow'` 使用 TickFlow）
- 扫描少量标的（而非全量），验证 429 重试路径
- 验证无 API key 时的 503 返回

**单元测试补充：**

- `scanner-all-routes.test.ts`：增加传 `source: 'unknown'` 返回 503 的用例
- `scanner-routes.test.ts`：同步更新签名并补充类似用例

## 风险与备注

- **API key 缺失**：某个数据源缺少 API key 时，该 `source` 返回 503，不影响其他数据源
- **502/504 等错误**：依然直接抛出，不会无限制重试；只对 429 做重试
- **前端兼容**：API 响应格式扩展了 `skipped` 字段，原有 `matched` 字段不变，向前兼容
- **OKX 插件状态**：OKX 插件当前 `subscribe()` 会 throw（不支持实时订阅），但 `fetchHistorical()` 和 `availableSymbols()` 均正常，不影响扫描功能
