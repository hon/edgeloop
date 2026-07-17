---
title: "crypto/web 交易日志页多数已真实化，mock 替换范围需实测确认"
topic: frontend-data-source-clarification
related_skills: [cto-orchestrate, knowledge-curator]
gotcha: "设计文档说'替换 TradeRecord mock'不等于 ledger/history 页真在用 mock——先 grep 引用再定范围"
---

# crypto/web 交易日志页多数已真实化，mock 替换范围需实测确认

## 上下文

Phase B（前端交易总结）设计文档 §9 写明："接 `GET /api/summary/round-trips` 真实数据，**替换 `crypto/web` 当前 `TradeRecord` mock**"。

字面理解会以为 `trading-ledger` / `trading-history` / `trading-journal` 三页都在用 `data/trades.ts` 的 `mockTradeData`，需要整体替换。

## 问题

若按字面理解直接改造 ledger/history 页，会做大量无效工作（重写已真实的数据获取层），甚至引入回归。

## 根因

实测 `grep -rn "mockTradeData"` 全仓：
- `data/trades.ts:4` 定义，`data/trades.ts:32` 仅被同文件 `getUniqueSymbols()` 内部引用。
- **没有任何页面 import `mockTradeData`**。

三页真实数据源：
- `trading-ledger`：`fetchFills()` → 真实 `/api/archive/fills`（主路径）+ 实时 `/api/trade/fills` 降级。
- `trading-history`：`fetchOrdersHistory()` → 真实 `/api/archive/orders`（主路径）+ 实时 `/api/trade/orders-history` 降级。
- `trading-journal` 看板：`mockDashboardStats`（`data/stats.ts`）——**唯一仍在用 mock 的入口**。

即 ledger/history 早已在 ADR-005 Phase 3 真实化，只剩 journal 看板是静态 mock。

## 方案

Phase B 的"替换 mock"实际范围收窄为：
1. **journal 看板**：从 `fetchRoundTrips()` 派生统计（`deriveStats`），保留 `mockDashboardStats` 作 fallback。
2. **ledger/history**：不动（已真实）。
3. 若需统一展示 round-trips 语义，仅在写总结页用 `fetchRoundTrips()`，不改 ledger/history 的归档 fills/orders 视图（两者是不同粒度：fills 是成交明细，round-trips 是结算聚合）。

## 经验

- **"替换 mock"类任务先做引用探针**：`grep` 确认 mock 实际被谁消费，再定改动范围，避免对早已真实化的代码做无效重写。
- 设计文档的分期描述可能滞后于已实现功能（ADR-005 已先于 Phase B 真实化 ledger/history），以代码现状为准。
- ponytail 视角：最小改动 = 只动真正用 mock 的那一处（journal 看板）。
