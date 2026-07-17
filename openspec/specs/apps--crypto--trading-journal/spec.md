# apps--crypto--trading-journal Specification

## Purpose
TBD - created by archiving change dynamic-trade-summary-phase-b. Update Purpose after archive.
## Requirements
### Requirement: 交易日志看板数据源真实化
系统 MUST 将交易日志 journal 看板（`TradingJournalPage`）的统计从 `mockDashboardStats` 静态 mock 切换为基于真实已结算 RoundTrip 派生。

> 注：ledger 台账页与 history 历史页已在 ADR-005 Phase 3 接真实 `/api/archive/*`，不在本 change 范围；`data/trades.ts` 的 `mockTradeData` 仅被其内部 `getUniqueSymbols` 引用，无页面消费。

#### Scenario: 加载真实 round-trips 派生统计
- **WHEN** journal 看板挂载并请求统计
- **THEN** 调用 `fetchRoundTrips()`（→ `GET /api/summary/round-trips`）获取真实 closed RoundTrip，通过 `deriveStats()` 计算胜率/净利/交易数/持仓时长，不再依赖静态 `mockDashboardStats`

#### Scenario: 空数据友好态
- **WHEN** `GET /api/summary/round-trips` 返回空或失败
- **THEN** 页面显示空态提示（"暂无已结算交易"），不报错崩溃；开发期可保留 `mockDashboardStats` 作为 fallback

#### Scenario: 字段映射兼容
- **WHEN** round-trips 字段（symbol/exchange/side/net_pnl/entry_time/exit_time）映射到看板卡片
- **THEN** 通过 `deriveStats()` 映射，UI 卡片结构不变

