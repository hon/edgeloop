---
topic: "external-api-timestamp-defensive-parsing"
gotcha: "外部 API 返回的 Unix 毫秒字段（cTime/uTime/fillTime 等）必须经 Number() + isNaN 兜底后再 new Date()。直接 new Date(unknown) 在字段缺失/空串/非数字时产生 Invalid Date，postgres.js 序列化阶段 Date.toISOString() 抛 RangeError: Invalid time value，导致整批 INSERT 崩溃（一条脏数据让全量同步失败）。"
related_skills: []
domain: "data-pipeline"
lesson_number: 42
created: 2026-07-18
updated: 2026-07-18
---

# 外部 API 时间字段必须防御性解析，不能直接 new Date()

## 上下文

`ArchiveService.syncOrders` / `syncFills` 将 OKX 历史订单 / 成交批量写入 `trade_orders` / `trade_fills`。
DDL 中 `c_time` / `u_time` / `fill_time` 均为 `TIMESTAMPTZ`。OKX 返回的 `cTime` / `uTime` / `fillTime` 是
Unix 毫秒（number 或数字字符串），但实际数据中存在缺失、`''`、非数字等脏值。

## 问题/现象

`sync:orders` 在将 OKX 历史订单写入 `trade_orders` 时，对 `cTime` / `uTime` 直接调用 `new Date(o.cTime)`。
当某条订单的 `cTime` / `uTime` 为缺失（`undefined`）、空串或非法值时：

1. `new Date(undefined)` / `new Date('')` / `new Date('abc')` 不抛错，静默返回 `Invalid Date` 对象
2. 错误推迟到序列化阶段：postgres.js 序列化 `Date` 时调用 `Date.toISOString()`
3. `Invalid Date.toISOString()` 抛 `RangeError: Invalid time value`
4. **整批 INSERT 崩溃**——一条脏数据让全量订单 / 成交同步失败

注意：postgres.js 的 `RangeError` stack trace 指向 postgres 内部或 pg 协议层，**不指向 `new Date` 调用方**，
定位极不直观。`syncFills` 路径若序列化恰好走 `string` 旁路会静默写 epoch 0（`new Date(undefined).toISOString()` 之外的
回退路径），更隐蔽——同样需要 `toSafeTimestamp` 兜底。

## 根因

`new Date(unknown)` 的隐式容错：JS 引擎不抛错、返回特殊 `Invalid Date` 对象。任何代码路径
（`Date.toISOString()`、`Date.getTime()` 之外的 `Date` API、JSON.stringify `Invalid Date`）都依赖
`Invalid Date` 检测。postgres.js 的序列化路径走的是 `Date.toISOString()`，触发 `RangeError`。

错误传播链：

```
OKX API → 脏 cTime (undefined/''/非数字)
  → new Date(o.cTime)  // 静默返回 Invalid Date 对象（不报错）
  → postgres.js sql(rows, ...cols)  // 不检查 Date 有效性
  → pg-protocol 序列化 Date.toISOString()  // 抛 RangeError
  → 整批 INSERT 失败 ← 错误源头在第 1 行 new Date，但报错在第 3 行
```

## 解决方案

在 `archive-service.ts` 新增 `toSafeTimestamp` 辅助函数，对所有进入 PG `TIMESTAMPTZ` 列的外部时间字段统一兜底：

```ts
/**
 * 将 OKX 毫秒时间字段安全转为 Date，非法值（缺失/空串/非数字）返回 null。
 *
 * 直接 new Date(o.cTime) 在字段缺失或非法时产生 Invalid Date，
 * postgres.js 序列化 Date 时 toISOString() 抛 RangeError，会导致整批 INSERT 崩溃。
 * 此处显式兜底，保证单条脏数据不中断批量同步。
 */
function toSafeTimestamp(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') return null
  const ms = Number(value)
  if (Number.isNaN(ms)) return null
  return new Date(ms)
}
```

调用点（archive-service.ts:261 / 319 / 320）：

```ts
// syncFills
fill_time: toSafeTimestamp(f.fillTime),
// syncOrders
c_time: toSafeTimestamp(o.cTime),
u_time: toSafeTimestamp(o.uTime),
```

脏值行为：字段置 `NULL`（而非崩溃 / 静默写 epoch），`raw_json` 完整保留原始值供事后复盘。

测试覆盖（archive-service.test.ts 脏时间字段用例）：

- `fillTime: ''` → `fill_time === null`，不抛错
- `fillTime: undefined` → `fill_time === null`，不抛错
- `cTime: ''` / `uTime: undefined` → 对应列 null，不抛错
- 合法毫秒值 → 正确转为 `Date`（验证 `getTime()` 精度无损）

## 经验教训

1. **DB 边界必须防御性解析**——所有进入 `pg INSERT` 的 `Date` 类型字段都应经 `Number()` + `isNaN` 兜底
   后再 `new Date()`。`new Date(unknown)` 是不安全的隐式契约。
2. **错误源头 ≠ 报错栈**——`new Date` 静默接受脏值，错误推迟到序列化阶段。调试时若看到
   `RangeError: Invalid time value` 且调用栈不指向 `new Date`，应在所有外部时间字段加防御性解析。
3. **postgres.js 序列化路径无 Date 有效性检查**——`sql(rows, ...cols)` 不会拦截 `Invalid Date`，
   必须在 mapper 层就兜底（不能在 writer 层兜底，writer 收到的已经是 `Invalid Date` 对象）。
4. **`raw_json` 是脏值的最后防线**——`TIMESTAMPTZ` 列置 `null` 后，原始值仍存于 `raw_json` 供复盘。
   设计时始终保留原始 payload 是低成本但高价值的兜底。
5. **模式可推广**——`toSafeTimestamp` 是 utility，不只 OKX 适用。任何外部时间字段写入 PG 都应
   复用此模式：parser 层不直接 `new Date(unknown)`，而是用 helper 函数显式 `null` 兜底。

## 验证

- 全部 archive-service 测试通过（含新增 2 条脏时间字段用例）
- `toSafeTimestamp` 兜底 + 单条脏字段不中断批量同步

## 关联

- [BUG-008](../bugs/pattern-index.md#bug-008脏时间字段导致-postgresjs-批量插入崩溃)
- `src/data-storage/sync-engine/src/archive/archive-service.ts` — `toSafeTimestamp()` 辅助函数（line 65-70）
- `src/data-storage/sync-engine/src/archive/archive-service.ts:261/319/320` — `toSafeTimestamp` 调用点
- `src/data-storage/sync-engine/test/archive-service.test.ts` — 脏时间字段测试用例
- `openspec/changes/fix-sync-orders-invalid-time/specs/data-storage--sync-engine--trade-archive-orders/spec.md` — spec 增补「c_time/u_time SHALL 经防御性解析」
- `openspec/changes/fix-sync-orders-invalid-time/specs/data-storage--sync-engine--trade-archive-fills/spec.md` — spec 增补「fill_time SHALL 经防御性解析」
