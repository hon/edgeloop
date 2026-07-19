## Context

`/summary` 列表页（上一变更改为 TableView）当前 symbol 列标题为「RoundTrip symbol」、值为裸 `symbol` 字符串，与项目内 `trading-journal/ledger` 页的「标的」列（`target-asset` 类型，双行：标的名 + 标的id 等宽小字）风格不一致。用户要求统一为该格式，并移除侧边栏「写总结」入口。

约束：
- `RoundTrip` 含 `symbol`（标的id，如 `VIRTUAL-USDT`）与 `instrument_name`（标的名，如 `VIRTUAL/USDT 永续`）。
- `target-asset` 列类型已在 `TradingLedgerPage` 注册（模块级单例），renderer 读取 `row.name` + `row.symbol`，本页行数据恰好具备这两字段，语义一致，可安全复用（区别于 lesson-046 的 `summary-actions` 冲突场景）。

## Goals / Non-Goals

**Goals:**
- 列标题「RoundTrip symbol」→「标的」。
- 值渲染为「标的名（name）+ 标的id（symbol 等宽小字）」双行，对齐 ledger 页。
- 删除 Sidebar「写总结」子项。

**Non-Goals:**
- 不改写总结入口总数（列表页右上角 CTA 保留）。
- 不改 `target-asset` 类型定义。
- 不改其他列表页。

## Decisions

### D1. 复用 `target-asset` 列类型而非新建
**Why**：ledger 页已注册 `target-asset`，renderer 正好是「name 双行 + symbol 等宽小字」，与本页需要的「标的名 + 标的id」完全一致。用 `isColumnTypeRegistered('target-asset')` 守卫跳过重复注册即可。
**Alternatives**：新建 `summary-target-asset` —— 否决，纯重复 ledger 已有类型，违反 lesson-046「同类语义应复用」的反面（此处语义真一致，应复用）。

### D2. 行数据补 `name` 字段
`enrichedSummaries` 增加 `name: rt?.instrument_name ?? '—'`，供 `target-asset` renderer 读取。

### D3. 删 Sidebar 子项
「总结复盘」分组保留「模版列表」「总结列表」，删「写总结」。写总结唯一入口收敛为列表页 CTA。

## Risks / Trade-offs

- [Risk] `target-asset` 单例被 ledger 页先注册、本页守卫跳过 → 但语义一致，无冲突。→ 无缓解必要。
- [Risk] 删导航项后用户找不到写总结入口 → 列表页 CTA 保留，且 `/summary/create` 直链仍可达。

## Migration Plan

1. 改 `SummaryListPage` 列定义与 enrichedSummaries。
2. 删 `Sidebar` 子项。
3. 跑测试 + tsc。
4. 合并归档。

**Rollback**：单文件小改，git revert 即可。

## Open Questions

- _(无)_
