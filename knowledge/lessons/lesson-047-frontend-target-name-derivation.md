---
title: 前端标的名应优先用 getSymbolName(symbol) 而非 instruments 表 JOIN 字段
topic: frontend-target-name-derivation
related_skills: [cto-orchestrate]
gotcha: 列表页「标的」名若取自后端 LEFT JOIN instruments 的 instrument_name，当 instrument_id 无匹配时为 NULL → 显示「—」；改用 getSymbolName(symbol) 与 ledger 页一致，零外部表依赖
date: 2026-07-19
---

# 前端标的名应优先用 getSymbolName(symbol) 而非 instruments 表 JOIN 字段

## 上下文

`/summary` 历史总结列表页将「标的」列改为 GridEngine TableView，复用 ledger 页的 `target-asset` 双行格式（标的名 + 标的id）。初版实现取 `rt.instrument_name` 作为标的名。

后端 `GET /api/summary/round-trips` 通过 `LEFT JOIN instruments i ... i.name as instrument_name` 返回该字段。当用户数据里 RoundTrip 的 `instrument_id` 在 `instruments` 表无匹配行时，LEFT JOIN 返回 NULL，前端 `rt?.instrument_name || '—'` 降级显示「—」。

## 问题

列表「标的」列渲染为「—」+「VIRTUAL-USDT」（name 取空、symbol 正常），不符合用户「显示标的名」的预期。

## 根因

- `instrument_name` 依赖 `round_trips.instrument_id → instruments` 的外键关联，是**可选 JOIN 字段**，数据源缺失即 NULL。
- `symbol` 来自 `round_trips` 表自身（`rt.*`），始终有值。
- 同项目的 `trading-ledger` 页「标的」列用 `getSymbolName(f.instId)` 从 symbol 字符串推导标的名（如 `VIRTUAL-USDT` → `VIRTUAL/USDT`），**不依赖 instruments 表**，因此总能显示。

## 方案

`SummaryListPage` 的 `enrichedSummaries` 行数据 `name` 字段由 `rt?.instrument_name || '—'` 改为 `getSymbolName(rt?.symbol ?? '')`，与 ledger 页完全对齐。测试 mock 同步去掉 `instrument_name`，断言验证派生后的标的名文本（`VIRTUAL/USDT`）。

数据修复（补全 instruments 表让 `instrument_name` 有值）是独立的数据迁移话题，超出前端展示修复范畴，否决。

## 经验

- 前端展示「标的名」这类可从 symbol 派生的字段时，**优先用既有的 `getSymbolName(symbol)`**（项目标准推导），而非依赖后端 JOIN 出来的可选字段——避免数据缺失时显示空占位。
- 同一项目内语义相同的展示字段（如两页的「标的名」）应保持**同一个数据来源**，不要一页用 symbol 推导、另一页用 instruments 表 JOIN，否则行为不一致且难排查。
- 测试 mock 若给了真实环境本不存在的字段值（如 mock `instrument_name: 'VIRTUAL/USDT 永续'`），会**掩盖真实数据问题**，使「—」缺陷在单测中不可见。mock 应贴近真实响应结构。

## 关联

- `src/apps/crypto/web/src/data/symbol-map.ts` — `getSymbolName()`
- `src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx` — ledger 页标的名列（参考实现）
- `src/apps/crypto/web/src/pages/summary/SummaryListPage.tsx` — 修复点
