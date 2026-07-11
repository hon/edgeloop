## Why

当前台账页面（`/trading-journal/ledger`）使用硬编码 mockTradeData，无法反映用户在 OKX 平台的真实手动交易记录。必须打通从 OKX 成交历史 → 后端的完整数据流，让台账页面自动填充用户的实际交易明细，消除手动录入的摩擦。

## What Changes

- **Rust OkxBroker** 新增 `get_fills()` 和 `get_orders_history()` 方法，分别对接 OKX `/api/v5/trade/fills` 和 `/api/v5/trade/orders-history` 接口
- **gRPC proto** 新增 `GetFills` 和 `GetOrdersHistory` 两个 RPC 及对应的消息类型
- **gRPC Rust server** 注册新 RPC 方法，代理到 OkxBroker
- **TS engine-client** 新增 `getFills()` / `getOrdersHistory()` gRPC 调用
- **LiveTradingService** 和对应 REST 路由暴露 `GET /api/trade/fills` 和 `GET /api/trade/orders-history`
- **前端 TradingLedgerPage** 接入 REST API 替换 mockTradeData，支持按时间范围拉取
- **辅助**：新增 `instId → 中文名称` 本地映射表，使 symbol 列可显示可读名称

## Capabilities

### New Capabilities
- `apps--crypto--trading-journal-ledger`: 台账页面 API 对接——从 REST API 拉取真实成交数据替换 mock，支持按年月筛选、缓存刷新

### Modified Capabilities
- `okx-broker`: 新增 `get_fills()` 和 `get_orders_history()` 需求——扩展 BrokerGateway trait 或作为 OkxBroker 专有方法，对接 OKX 历史成交/历史订单 API
- `trading-engine--proto`: 新增 `GetFills`、`GetOrdersHistory` 两个 RPC 及对应的请求/响应消息定义
- `live-trading-service`: 新增 `GET /api/trade/fills` 和 `GET /api/trade/orders-history` 两个 REST 端点

## Impact

- **后端 Rust**：`src/trading-engine/core/src/broker/okx.rs` 新增 2 个方法；`src/trading-engine/core/proto/trading-engine.proto` 新增消息和 RPC；`src/trading-engine/core/src/server/` 注册新 handler
- **后端 TS**：`src/services/live-trading/server/types.ts` 新增类型；`src/services/live-trading/server/engine-client.ts` 新增 gRPC 调用；`src/services/live-trading/server/live-trading-routes.ts` 新增路由
- **前端**：`src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx` 从 mock 改为 API 调用；新增 `src/apps/crypto/web/src/data/symbol-map.ts`（instId → 中文名映射）
- **无新增依赖**：HTTP client、序列化均复用现有基础设施
