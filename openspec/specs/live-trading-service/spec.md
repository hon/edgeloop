# live-trading-service Specification

## Purpose

定义交易编排层（`services/live-trading/`）的 REST API 和行为规范。该服务作为 TS 侧编排层，通过 gRPC 与 Rust trading-engine 通信，提供下单、撤单、查单、持仓和账户查询能力，并包含市场特有业务校验（如 A 股交易时段检查）。

## 关联设计

- [Broker Gateway 三层架构](../global/broker-gateway-architecture.md) §5 — 第三层交易编排层
- [Phase 2.4 变更设计](../../changes/archive/2026-07-10-live-trading-p2-4-integration/design.md)
## Requirements
### Requirement: Execute order via gRPC

The `POST /api/trade/execute` endpoint SHALL accept order parameters and delegate to the Rust trading-engine via gRPC `ExecuteOrder`.

The endpoint SHALL accept the following JSON body fields:
- `exchange` (string, required) — Broker identifier (e.g., "paper", "okx")
- `symbol` (string, required) — Trading pair (e.g., "BTC-USDT-SWAP")
- `side` (number, required) — 1=Buy, 2=Sell
- `orderType` (number, required) — 1=Market, 2=Limit, 3=StopMarket, 4=StopLimit
- `quantity` (string, required) — Decimal serialized as string
- `price` (string, optional) — Limit price for limit orders
- `clientOrderId` (string, required) — Idempotency key (UUID)

#### Scenario: Execute market buy order
- **WHEN** client sends POST /api/trade/execute with `{"exchange":"paper","symbol":"BTC-USDT-SWAP","side":1,"orderType":1,"quantity":"100","clientOrderId":"uuid-1"}`
- **THEN** the system SHALL return an OrderReply with status=4 (FILLED) and non-empty orderId

#### Scenario: Execute limit order
- **WHEN** client sends POST /api/trade/execute with `{"exchange":"paper","side":1,"orderType":2,"quantity":"100","price":"50000","clientOrderId":"uuid-2"}`
- **THEN** the system SHALL return an OrderReply with status=2 (SUBMITTED)

#### Scenario: Invalid order returns error
- **WHEN** client sends POST /api/trade/execute with missing or invalid fields
- **THEN** the system SHALL return HTTP 400 with an error message

### Requirement: Cancel order via gRPC

The `POST /api/trade/cancel` endpoint SHALL accept `orderId` and `exchange`, and delegate to `CancelOrder` gRPC.

#### Scenario: Cancel existing order
- **WHEN** client sends POST /api/trade/cancel with valid `orderId` and `exchange`
- **THEN** the system SHALL return `{"success":true}` with the exchange_order_id

#### Scenario: Cancel non-existent order
- **WHEN** client sends POST /api/trade/cancel with invalid `orderId`
- **THEN** the system SHALL return HTTP 400 with error message

### Requirement: Query order status via gRPC

The `GET /api/trade/order?orderId=` endpoint SHALL delegate to `GetOrder` gRPC.

#### Scenario: Query existing order
- **WHEN** client sends GET /api/trade/order?orderId=valid-id
- **THEN** the system SHALL return the OrderReply with the order's current status

### Requirement: Query positions via gRPC

The `POST /api/trade/positions` endpoint SHALL delegate to `GetPositions` gRPC.

#### Scenario: Query positions for exchange
- **WHEN** client sends POST /api/trade/positions with `{"exchange":"paper","symbols":[]}`
- **THEN** the system SHALL return a list of current positions

### Requirement: Query account info via gRPC

The `POST /api/trade/account` endpoint SHALL delegate to `GetAccount` gRPC.

#### Scenario: Query account for exchange
- **WHEN** client sends POST /api/trade/account with `{"exchange":"paper"}`
- **THEN** the system SHALL return account equity, cash balance, and margin info

### Requirement: A-stock trading hour check

The `LiveTradingService.execute()` SHALL reject orders for `MarketType.A_STOCK` outside Chinese stock market trading hours (9:30-11:30, 13:00-15:00 CST).

#### Scenario: A-stock order outside trading hours
- **WHEN** `execute()` is called with `market = MarketType.A_STOCK` outside trading hours
- **THEN** the system SHALL throw an error "A 股非交易时段"

### Requirement: gRPC deadline timeout

All gRPC calls SHALL have a configurable timeout: 10 seconds for mutating operations (execute, cancel), 30 seconds for queries.

#### Scenario: gRPC timeout
- **WHEN** gRPC server does not respond within timeout
- **THEN** the client SHALL throw an error "gRPC deadline exceeded"

### Requirement: Trace context propagation

Every gRPC call SHALL inject trace context via metadata headers (`traceparent`, `x-trace-id`) using `@hon/edgeloop-telemetry`'s `createGrpcClientInterceptor()`.

#### Scenario: Trace headers injected
- **WHEN** gRPC call is made
- **THEN** metadata SHALL contain non-empty `traceparent` and `x-trace-id` headers

### Requirement: Proto field name conversion

The gRPC client SHALL convert between TypeScript camelCase and proto snake_case field names bidirectionally.

#### Scenario: CamelCase to snake_case
- **WHEN** `clientOrderId` is sent as a parameter
- **THEN** the proto request SHALL contain `client_order_id` field

### Requirement: Query fills via gRPC

`LiveTradingService` SHALL 新增 `getFills()` 方法，通过 gRPC `GetFills` RPC 委托 Rust trading-engine 查询成交明细。

方法签名：
```ts
async getFills(params: GetFillsParams): Promise<FillsReply>
```

`GetFillsParams` 接口 SHALL 包含：
- `exchange: string` — 交易所标识
- `instType?: string` — 产品类型，默认 "SWAP"
- `begin?: number` — 开始时间 (Unix 毫秒)
- `end?: number` — 结束时间 (Unix 毫秒)
- `limit?: number` — 返回条数上限，默认 100

#### Scenario: 查询 OKX 成交明细
- **WHEN** `getFills({ exchange: "OKX", begin: 1710000000000, end: 1710086400000 })` 被调用
- **THEN** 系统通过 gRPC `GetFills` 查询并返回成交列表

### Requirement: GET /api/trade/fills REST endpoint

系统 SHALL 暴露 `GET /api/trade/fills` 端点，查询交易所成交明细。

查询参数：
| 参数 | 类型 | 必填 | 说明 |
|------|------|:----:|------|
| `exchange` | string | 是 | 交易所标识 |
| `instType` | string | 否 | 产品类型，默认 SWAP |
| `begin` | number | 否 | 开始时间 (Unix 毫秒) |
| `end` | number | 否 | 结束时间 (Unix 毫秒) |
| `limit` | number | 否 | 返回条数上限，默认 100 |

响应格式：`{ fills: FillInfo[] }`

#### Scenario: 查询指定月份成交明细
- **WHEN** 前端发送 `GET /api/trade/fills?exchange=OKX&begin=1710000000000&end=1710086400000`
- **THEN** 系统返回该时间范围内 OKX 的成交明细列表

#### Scenario: 不支持的交易所返回 400
- **WHEN** 前端发送 `GET /api/trade/fills?exchange=paper`
- **THEN** 系统返回 HTTP 400 及错误消息 "fills not supported for exchange: paper"

### Requirement: Query orders history via gRPC

`LiveTradingService` SHALL 新增 `getOrdersHistory()` 方法，通过 gRPC `GetOrdersHistory` RPC 委托 Rust trading-engine 查询历史订单。

#### Scenario: 查询已成交历史订单
- **WHEN** `getOrdersHistory({ exchange: "OKX", state: "filled" })` 被调用
- **THEN** 系统通过 gRPC 查询并返回历史订单列表

### Requirement: GET /api/trade/orders-history REST endpoint

系统 SHALL 暴露 `GET /api/trade/orders-history` 端点，查询交易所历史订单。

#### Scenario: 查询已成交历史订单
- **WHEN** 前端发送 `GET /api/trade/orders-history?exchange=OKX&state=filled`
- **THEN** 系统返回 OKX 已成交历史订单列表

