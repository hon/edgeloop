## Context

上一变更 `tune-summary-list-column-and-nav` 将总结列表列改为「标的」，复用 ledger 页的 `target-asset` 双行格式（标的名 + 标的id）。但实现中标的名取自 `rt.instrument_name`（instruments 表 LEFT JOIN 结果），而真实数据里这些 RoundTrip 的 `instrument_id` 未关联到有效 instrument，导致 `instrument_name` 为 NULL，显示「—」。

ledger 页的 `target-asset` renderer 读取 `row.name`，其来源是 `getSymbolName(f.instId)`——从 symbol 字符串推导（如 `VIRTUAL-USDT` → `VIRTUAL/USDT`），不依赖 instruments 表。两页「标的名」语义应一致。

## Goals / Non-Goals

**Goals:**
- 标的名由 `getSymbolName(rt.symbol)` 推导，与 ledger 页完全一致。
- 即使 instruments 表缺数据，标的名仍正常显示。

**Non-Goals:**
- 不修改后端 round-trips 接口（数据补全是独立话题）。
- 不修改 `target-asset` 类型定义。

## Decisions

### D1. 用 `getSymbolName(rt.symbol)` 而非 `rt.instrument_name`
**Why**：对齐 ledger 页既有模式（symbol 推导标的名，零外部表依赖），且修复当前「—」缺陷。
**Alternatives**：补全 instruments 表数据让 `instrument_name` 有值——否决，属数据迁移，超出前端展示修复范畴，且依赖后端 seed。

## Risks / Trade-offs

- [Risk] `getSymbolName` 对未知格式返回原字符串 —— 这是预期降级（至少显示 symbol 本身），优于「—」。

## Migration Plan

1. 改 `SummaryListPage` import 与 `name` 字段。
2. 改测试 mock/断言。
3. 跑测试 + tsc。
4. 合并归档。

**Rollback**：单字段改动，git revert 即可。

## Open Questions

- _(无)_
