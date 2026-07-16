## 1. 后端：归档读取 API（3.1）

- [x] 1.1 `src/services/live-trading/server/live-trading-routes.ts`：在 `RouteOptions` 注入 `sql` 客户端（postgres.js，沿用 `strategies.ts` 模式），新增 `GET /archive/fills` 与 `GET /archive/orders` 两个只读 route。读取 `trade_fills` / `trade_orders`，JOIN `instruments` 还原 `instId`（取 `raw_json->>'okxInstId'`），按时间范围过滤 + `limit`，返回与现有 `FillsReply` / `OrdersHistoryReply` 兼容的 `{ fills: [...] }` / `{ orders: [...] }`。PG 不可用或无 `DATABASE_URL` 时返回 503。
- [x] 1.2 `src/services/live-trading/server/index.ts`：当 `DATABASE_URL` 存在时初始化 `sql`（`postgres(DATABASE_URL)`）并注入 route `opts`，缺失时传 `undefined`（归档 route 自行 503）。

## 2. 前端：台账页切数据源（3.2）

- [x] 2.1 `src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx`：`fetchFills` 将 `fetch('/api/trade/fills...')` 改为 `fetch('/api/archive/fills...')`；归档返回空时回退 `EngineClient` 实时 API（`/api/trade/fills`）并置 `syncing` 状态展示「同步中」。

## 3. 前端：历史页切数据源（3.3 / 3.4）

- [x] 3.1 `src/apps/crypto/web/src/pages/trading-history/TradingHistoryPage.tsx`：`fetchOrdersHistory` 将 `fetch('/api/trade/orders-history...')` 改为 `fetch('/api/archive/orders...')`；归档返回空时回退实时 API 并展示「同步中」。
- [x] 3.2 删除 `fillSums()` 函数及其在 `fetchOrdersHistory` 中的调用，成交数量直接采用 `o.fillSz`。

## 4. 验证

- [x] 4.1 运行 `pnpm --filter @hon/edgeloop/service-live-trading typecheck`（或 `tsc --noEmit`）确认后端类型通过。
- [x] 4.2 运行 `pnpm --filter @hon/edgeloop/crypto-ui typecheck` 确认前端类型通过。
- [x] 4.3 在 PG 有归档数据（或 mock）时验证 `/api/archive/fills` 与 `/api/archive/orders` 返回字段与现有接口一致；前端两个页面正常渲染并展示降级态。
