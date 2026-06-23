---
topic: "db-string-case-sensitivity"
gotcha: "PG 的 = 运算符区分大小写。前端传 'okx' 但 PG 存 'OKX' → WHERE exchange = 'okx' 返回 0 行。所有字符串查询参数应在 DB 边界统一规范化（如 .toUpperCase()），两端各管各必然漂移"
related_skills: ["error-handling-guide"]
domain: "data-pipeline"
lesson_number: 23
created: 2026-06-23
updated: 2026-06-23
---

# PG 字符串比较区分大小写，DB 边界必须统一规范化

## 上下文

数字货币 Scanner 通过 Orchestrator 的 `GET /api/v1/market/symbols?source=OKX` 获取可用标的列表。前端 `ScannerPage.tsx` 传入 `source: 'okx'`（小写），Orchestrator 执行：

```sql
SELECT DISTINCT exchange, symbol FROM kline_crypto WHERE exchange = 'okx'
```

PG 的 `=` 运算是 **case-sensitive** 的。`kline_crypto.exchange` 列的值是 `'OKX'`（大写），`'okx' ≠ 'OKX'`，查询返回 **0 行**。

## 问题/现象

1. Scanner 收到 0 个标的，循环体从未执行
2. SSE 流只推送一个 `complete: { matched: 0 }` 事件
3. 前端显示"扫描完成，0 个匹配"，但**没有任何报错**
4. 直接 curl 测试 `?source=OKX`（大写）能正常工作，掩盖了浏览器端传小写的问题

**核心症状**：数据静默消失——无错误、无警告、无进度，系统"正常运行"但结果为空。

## 根因分析

**三个节点各自维护字符串，无统一规范**：

```
前端 ScannerPage.tsx    →  source = 'okx'        (小写，硬编码)
Scanner orchestrator-client →  GET ?source=okx     (透传，不转大写)
Orchestrator market.ts  →  WHERE exchange = ${source}  (直接 SQL，区分大小写)
PG kline_crypto         →  exchange = 'OKX'       (大写，由 sync-engine 写入)
```

**关键错误**：假定 SQL 字符串比较是不区分大小写的。PG 默认是 case-sensitive，`ILIKE` 才会忽略大小写。

**为什么之前没发现**：
- 早期测试直接用 curl 传大写 `OKX`
- 管理后台同步页面的 UI 也传大写
- 只有 Scanner 前端硬编码了小写

## 结论/方案

### 修复：在 DB 边界统一转大写

```typescript
// scanner-all-routes.ts — 所有调用 getAvailableSymbols 的地方
descriptors = await getAvailableSymbols(source.toUpperCase())
```

### 可选根治（后续改进）

| 位置 | 方案 | 优劣 |
|------|------|------|
| Orchestrator SQL | `WHERE UPPER(exchange) = UPPER(${source})` | 牺牲索引性能 |
| PG 写入端 | 写入时统一 `UPPER(exchange)` | 数据迁移成本高 |
| Scanner 入口 | `source.toUpperCase()` | ✅ 零成本，当前实施 |

### 设计原则

1. **DB 边界是最后防线**：任何进入 SQL 查询的字符串参数，在 DB 边界处统一规范化
2. **不要假设上游已规范化**：前端、中间层、Orchestrator 都可能传不同的大小写
3. **首选方案：在离 SQL 最近的地方修复**——改动最小，影响面最小

## 相关参考

- [lesson-019: 数据流静默中断](./lesson-019-silent-data-flow-block.md) — 同类静默数据问题
- [lesson-021: 单一真相源原则](./lesson-021-single-source-of-truth-for-sync-state.md)
