## Context

`ArchiveService.syncOrders` 将 OKX 历史订单批量写入 `trade_orders`。当前对 `c_time`/`u_time` 直接 `new Date(o.cTime)`，当字段缺失/非法时产生 `Invalid Date`，postgres.js 在序列化 `Date` 时 `toISOString()` 抛 `RangeError`，导致整批 INSERT 失败。修复为防御性解析。

## Goals / Non-Goals

**Goals:**
- 单条订单时间字段缺失/非法时，仅该字段置 `NULL`，不中断批量同步。
- 合法毫秒值仍正确转为 `TIMESTAMPTZ`。

**Non-Goals:**
- 不改动 OKX 拉取、instType 遍历、instruments 解析等其他逻辑。
- 不引入新依赖或重试机制（脏数据直接跳过该字段，符合归档"尽力入库"语义）。

## Decisions

- **用 `Number()` 转换 + `isNaN` 兜底**：OKX `cTime`/`uTime` 是 Unix 毫秒字符串，`Number()` 比 `new Date(string)` 更可控；转换失败（`NaN`）或原值为空时置 `null`，而非抛错。
  - 备选：`new Date(Number(o.cTime))` 也可，但 `new Date(NaN)` 仍产生 `Invalid Date`，须在 postgres 序列化前就兜底为 `null`，故显式判 `isNaN`。
- **`u_time` 与原逻辑对齐**：`o.uTime ? toSafeDate(o.uTime) : null`，`toSafeDate` 内部同样兜底 `NaN → null`。

## Risks / Trade-offs

- [Risk] 缺失 `c_time` 的订单在库中时间为 `NULL` → 归零边界切分依赖 `c_time` 排序，脏订单可能错位。Mitigation：OKX 历史订单 `cTime` 实际恒定存在，此兜底仅防极端脏数据；且 `raw_json` 完整保留原始值供复盘。

## Migration Plan

- 仅改 `archive-service.ts`，无 DB schema 变更，无迁移。修复后重跑 `sync:orders` 即生效。
- 回滚：git revert 该文件即可。
