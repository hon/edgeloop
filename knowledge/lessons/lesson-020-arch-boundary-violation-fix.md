---
topic: "arch-boundary-violation"
gotcha: "分层违规可能被 arch-guardian 自动检测。修复模式：下层暴露 HTTP API → 上层通过 HTTP client 调用，避免编译时依赖"
related_skills: ["arch-guardian"]
domain: "architecture"
lesson_number: 20
created: 2026-06-22
updated: 2026-06-22
---

# 架构分层边界违规的检测与修复模式

## 上下文

项目依赖规则要求 `apps → ai-orchestrator → strategy-signal → trading-engine → market-interface`，apps 层必须通过 orchestrator 访问下层能力。

`apps/scanner/server` 中 `scanner-all-routes.ts` 的 `POST /api/scan-all` 和 `POST /api/scan-all/stream` 路由通过 `PgDataStore.getAvailableSymbols()` 直接查询数据库获取标的列表，形成了 `apps → market-interface` 的直接编译时依赖。

`arch-guardian` skill 通过扫描 `import` 语句自动检测到这种越层依赖。

## 问题

Scanner 的 `package.json` 包含：
```json
"@hon/edgeloop/market-data": "workspace:*"
```

`scanner-all-routes.ts` 中：
```ts
import type { PgDataStore } from '@hon/edgeloop/market-data'
// ...
const descriptors = await store.getAvailableSymbols({ source })
```

这违反项目依赖规则——apps 层不应直接引用 `market-interface` 层的类型和实现。

## 根因

历史遗留：Scanner 最初是 platform 层（`strategy-signal/scanner/`）的一部分，直接访问 `PgDataStore` 在当时是合法的。迁移到 `apps/scanner/` 后（`migrate-scanner-to-apps` 变更），依赖关系未同步清理，仅 `getAvailableSymbols()` 这一个函数调用形成了违规。

## 解决方案

### 修复模式：Orchestrator Proxy Route + HTTP Client

**orchestrator 侧**（`src/ai-orchestrator/server/src/routes/market.ts`）：

```typescript
// 新增路由直接 SQL 查询 PG 表，不引入 PgDataStore 依赖
app.get('/api/v1/market/symbols', async (request, reply) => {
  const { source } = request.query as { source?: string }
  if (!source) return reply.status(400).send({ error: '缺少 source 参数' })

  const rows = await sql`
    SELECT DISTINCT exchange, symbol
    FROM kline_crypto
    WHERE exchange = ${source}
    UNION
    SELECT DISTINCT exchange, symbol
    FROM kline_a
    WHERE exchange = ${source}
  `
  return { symbols: rows }
})
```

**scanner 侧**（`src/apps/scanner/server/orchestrator-client.ts`）：

```typescript
export async function getAvailableSymbols(source: string): Promise<SymbolDescriptor[]> {
  const res = await fetch(`${ORCHESTRATOR_URL}/api/v1/market/symbols?source=${source}`)
  if (!res.ok) throw new Error(`Orchestrator returned ${res.status}`)
  const data = await res.json()
  return data.symbols
}
```

### 关键决策

| 问题 | 选择 | 理由 |
|------|------|------|
| orchestrator 怎么查 PG | 直接 SQL 查询 `kline_crypto`/`kline_a` 表 | 轻量，orchestrator 已有 PG 连接 |
| client 放哪 | `apps/scanner/server/orchestrator-client.ts` | 与现有代码同层，不过度设计 |
| 错误处理 | 或不可达 → 抛出异常 → 由 scanner 中间件捕获返回 502 | 依赖不可用时应该报错而非静默失败 |

## 可复用经验

1. **迁移后必须清理旧依赖** — 模块迁移到新层级后，所有旧层级的 import 都需要同步清理。grep `from '@hon/edgeloop'` 在迁移后应该作为检查清单项。
2. **arch-guardian 可以尽早发现违规** — 在代码审查阶段即发现问题，避免违规扩散。
3. **「仅一个函数」违规也是违规** — 即使只有一个 import 语句违反依赖规则，也应修复。依赖规则没有"少量豁免"。
4. **修复模式通用** — 任何"上层需要访问下层能力"的场景都可以用「下层暴露 HTTP 端点 + 上层 HTTP client」解耦。这种方式虽然多了一次网络跳转，但保持了编译期依赖方向的正确性。
