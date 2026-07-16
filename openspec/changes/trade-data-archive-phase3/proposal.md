## Why

Phase 0–2 已完成：OKX 成交/订单已通过 `sync-engine` 归档到本地 PG（`trade_fills` / `trade_orders`），并由常驻 cron + 页面 best-effort 触发补齐。但前端（交易台账、历史交易记录）仍直接实时查 `EngineClient` 的 OKX API，页面加载依赖交易所实时响应，存在延迟与偶发失败。Phase 3 将前端切到读本地 PG 归档，加载不再依赖 OKX 实时 API。

## What Changes

- **新增归档读取 API**：在 `live-trading` 服务新增 `GET /api/archive/fills` 与 `GET /api/archive/orders`，读取本地 PG 的 `trade_fills` / `trade_orders`（JOIN `instruments` 还原 OKX `instId`）。
- **前端切换数据源**：`TradingLedgerPage` 从 `/api/trade/fills` 切到 `/api/archive/fills`；`TradingHistoryPage` 从 `/api/trade/orders-history` 切到 `/api/archive/orders`。
- **去除实时聚合**：`TradingHistoryPage` 删除 `fillSums` 实时 fills 聚合（PG 已存好 `fill_qty`，直接采用）。
- **冷启动降级**：PG 缺数据时回退到 `EngineClient` 实时 API 并展示「同步中」状态，避免首次打开空白。

## Capabilities

### New Capabilities
- `apps--crypto--trading-archive-api`: `live-trading` 服务新增从本地 PG 读取归档成交/订单的只读 API（`/api/archive/fills`、`/api/archive/orders`），返回与现有钱包 API 兼容的响应结构。

### Modified Capabilities
- `apps--crypto--trading-journal--ledger`: 交易台账页数据源从实时 API 切换为本地 PG 归档读取，新增「同步中」降级态。
- `apps--crypto--trading-journal--history`: 历史交易记录页数据源切换为归档读取，移除实时 `fillSums` 聚合，新增降级态。

## Impact

- 后端：`src/services/live-trading/server/live-trading-routes.ts`（新增 route + 注入 `sql` 客户端）、`src/services/live-trading/server/index.ts`（初始化 PG 连接）。
- 前端：`src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx`、`src/apps/crypto/web/src/pages/trading-history/TradingHistoryPage.tsx`。
- 依赖：live-trading 服务新增 `DATABASE_URL` 环境变量依赖（读 PG）。
- 契约：归档 API 的响应字段与现有 `FillsReply` / `OrdersHistoryReply` 保持一致，前端仅换 endpoint。
