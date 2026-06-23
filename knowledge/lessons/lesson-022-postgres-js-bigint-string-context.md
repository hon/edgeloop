---
topic: "postgres-js-bigint-string"
gotcha: "postgres.js 默认将 PG BIGINT 返回为 JavaScript string（精度保护）。在算术上下文中（`lastTs + intervalMs`）会触发字符串拼接而非加法；必须显式 `Number()` 转换"
related_skills: ["error-handling-guide"]
domain: "data-pipeline"
lesson_number: 22
created: 2026-06-23
updated: 2026-06-23
---

# postgres.js BIGINT 默认返回 string：算术上下文中的隐式拼接陷阱

## 上下文

在 `db-driven-sync-state` 变更中，新增 `DbWriter.getMaxTimestamp()` 方法从 PG 查询每个标的的最大 `timestamp_start`：

```ts
// pg-writer.ts
async getMaxTimestamp(exchange: string, symbol: string, interval: string): Promise<number | null> {
  const aStockSources = ['TICKFLOW', 'PYTDX']
  if (aStockSources.includes(exchange)) {
    const rows = await this.sql<{ max_ts: number | null }[]>`
      SELECT MAX(EXTRACT(EPOCH FROM date_closed) * 1000)::bigint AS max_ts
      FROM kline_a
      WHERE instrument_id = ${symbol}
        AND interval = ${interval}
        AND data_source = ${exchange}
    `
    return rows[0]?.max_ts != null ? Number(rows[0].max_ts) : null
  }
  // ...
}
```

注意 A 股分支显式声明返回类型 `{ max_ts: number | null }`，**但 postgres.js 默认将 `BIGINT` 返回为 JavaScript string**（精度保护——`Number.MAX_SAFE_INTEGER` 之后精度丢失）。这里必须显式 `Number(rows[0].max_ts)` 转换。

## 问题/现象

postgres.js 的默认类型映射规则：

| PG 类型 | postgres.js 默认返回 | 备注 |
|---------|---------------------|------|
| `INT` / `INTEGER` | `number` | 安全整数范围内 |
| `BIGINT` | **string** | 避免精度丢失（2^53 以上） |
| `NUMERIC` | string | 避免精度丢失 |
| `DOUBLE PRECISION` | number | 浮点 |
| `TIMESTAMP` | `Date` | 自动转换 |
| `DATE` | string (`'YYYY-MM-DD'`) | 需手动解析 |

如果在 SQL 中用 `::bigint` 显式转换，或列本身是 `BIGINT`，postgres.js 都会返回 string。

### 陷阱：算术上下文中触发字符串拼接

```ts
// 错误示例（陷阱）
async getMaxTimestamp(...): Promise<number | null> {
  const rows = await this.sql<{ max_ts: number | null }[]>`
    SELECT MAX(timestamp_start) AS max_ts FROM kline_crypto WHERE ...
  `
  return rows[0]?.max_ts ?? null  // ← 实际返回 string "1718812800000"
}
```

调用方代码（`SyncManager.syncSymbol`）：

```ts
const lastTs = full ? 0 : (await this.db.getMaxTimestamp(exchange, symbol, interval) ?? 0)
// lastTs = "1718812800000" (string) — TS 类型标注 number 不会触发编译错误

// 后续 fetchKlines 使用 lastTs
const from = lastTs + 1
// "1718812800000" + 1 = "17188128000001"  ← 字符串拼接！
// 期望: 1718812800001 (number)
```

**结果**：`from` 变成 19 位字符串（多一位），传给 API 必然报错或返回空数据。`full` 模式不进入该分支（`lastTs=0`）所以不受影响；增量模式首条数据同步就触发该 bug。

### 为什么 TypeScript 不会捕获

postgres.js 的类型推断是泛型 `Sql<{}>`，开发者在 `sql<{ max_ts: number | null }[]>` 中声明了期望类型，但**运行时返回的实际类型不经过类型检查**——TypeScript 编译通过，运行时不通过。

## 根因分析

### postgres.js 设计取舍

postgres.js 选择将 `BIGINT` 返回为 string，是为正确性让步：

```js
// PG BIGINT 范围: -2^63 到 2^63-1
// JavaScript Number 安全整数: -2^53 + 1 到 2^53 - 1
// 超过安全范围会丢失精度，例如 2^54 + 1 === 2^54
```

为避免精度丢失，postgres.js 默认将 `BIGINT` 转 string 让应用层显式处理。代价就是必须在算术上下文前显式 `Number()`。

### 配置选项

postgres.js 提供类型转换配置：

```ts
postgres(connectionString, {
  types: {
    // 选项 1：自定义转换器
    bigint: postgres.BigInt,  // 返回 BigInt 类型
  },
})
```

但**默认配置下无转换**，所以必须理解这一行为。

### 现有项目范式

`pg-store.ts:244` 已有正确范式：

```ts
const crypto = await this.sql`
  SELECT exchange, symbol, "interval",
         MAX(timestamp_start) AS last_ts,
         COUNT(*) AS row_count
  FROM kline_crypto
  GROUP BY exchange, symbol, "interval"
`
for (const r of crypto) {
  statuses.push({
    exchange: String(r.exchange),
    symbol: String(r.symbol),
    interval: String(r.interval),
    lastSync: Number(r.last_ts),  // ← 显式 Number() 转换
    rowCount: Number(r.row_count),  // ← BIGINT COUNT(*) 也需要转换
  })
}
```

`COUNT(*)` 返回 `BIGINT` 也走同样规则——必须 `Number(r.row_count)`。

## 结论/方案

### 修复原则

1. **BIGINT 列查询后必须显式 `Number()`**——尤其在需要参与算术运算的字段（时间戳、计数）
2. **TypeScript 类型标注不保证运行时类型**——`sql<{ max_ts: number | null }[]>` 是开发者的意图声明，postgres.js 不会按声明转换
3. **优先在数据边界转换**——`DbWriter.getMaxTimestamp` 返回 `Promise<number | null>`（已转 number）比返回 string 更安全
4. **`?? null` 不会处理 string**——`??` 只处理 `null` 和 `undefined`，不处理 `0`、`""`、`"0"`。如果 `max_ts` 是 string `"0"`，`??` 不会触发 fallback
5. **算术运算前的隐式拼接是最危险的形式**——`"1718812800000" + 1` 不报错、不警告，编译时类型检查也通过

### 修复后的正确实现

```ts
async getMaxTimestamp(exchange: string, symbol: string, interval: string): Promise<number | null> {
  const aStockSources = ['TICKFLOW', 'PYTDX']
  if (aStockSources.includes(exchange)) {
    const rows = await this.sql<{ max_ts: number | null }[]>`
      SELECT MAX(EXTRACT(EPOCH FROM date_closed) * 1000)::bigint AS max_ts
      FROM kline_a
      WHERE instrument_id = ${symbol}
        AND interval = ${interval}
        AND data_source = ${exchange}
    `
    return rows[0]?.max_ts != null ? Number(rows[0].max_ts) : null  // ✅ 显式 Number()
  }
  const rows = await this.sql<{ max_ts: number | null }[]>`
    SELECT MAX(timestamp_start) AS max_ts  // timestamp_start 是 BIGINT
    FROM kline_crypto
    WHERE exchange = ${exchange}
      AND symbol = ${symbol}
      AND interval = ${interval}
  `
  return rows[0]?.max_ts != null ? Number(rows[0].max_ts) : null  // ✅ 显式 Number()
}
```

### 检测启发

当涉及 postgres.js 查询结果时，以下情况必须显式 `Number()`：

| 场景 | 必须转换的原因 |
|------|---------------|
| `BIGINT` 列直接查询 | postgres.js 默认返回 string |
| `COUNT(*)`、`MAX(bigint_col)` 等聚合函数 | 返回类型是 `BIGINT` |
| `::bigint` 显式类型转换 | 强制走 BIGINT → string 路径 |
| `EXTRACT(EPOCH FROM ...) * 1000` | 浮点乘以 1000 后如 cast 为 bigint 则返回 string |
| 参与 `+`、`-`、`*`、`/`、`>`、`<` 算术运算 | 字符串拼接/字典序比较将产生错误结果 |

### 关键代码文件

- `src/data-storage/sync-engine/src/sink/pg-writer.ts` — `getMaxTimestamp` 显式 `Number()` 转换
- `src/market-interface/data/src/pg-store.ts:244` — 既有范式参考

## 相关参考

- [postgres.js 官方文档 - Types](https://github.com/porsager/postgres#types)
- [lesson-017：PostgreSQL 迁移实施的常见陷阱](./lesson-017-pg-migration-implementation-gotchas.md) — 第 4 节"postgres.js 模板字符串类型兼容性"补充
- [data-storage--sync-engine--db-driven-sync spec](../../openspec/changes/archive/2026-06-23-db-driven-sync-state/specs/data-storage--sync-engine--db-driven-sync/spec.md)
