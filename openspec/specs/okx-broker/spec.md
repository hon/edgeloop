# okx-broker Specification

## Purpose
TBD - created by archiving change okx-broker-adapter. Update Purpose after archive.
## Requirements
### Requirement: HMAC-SHA256 signature authentication

The OkxBroker SHALL generate OK-ACCESS-SIGN header as Base64(HMAC-SHA256(timestamp + method + path + body, secret_key)) per OKX API v5 specification.

#### Scenario: Sign GET request
- **WHEN** generating signature for GET `/api/v5/account/balance?ccy=BTC` with timestamp `2023-01-01T00:00:00.000Z`
- **THEN** the signature SHALL match `CryptoJS.enc.Base64.stringify(CryptoJS.HmacSHA256(timestamp + 'GET' + '/api/v5/account/balance?ccy=BTC', secret_key))`

#### Scenario: Sign POST request
- **WHEN** generating signature for POST `/api/v5/trade/order` with body `{"instId":"BTC-USDT"}`
- **THEN** the signature SHALL include the full body string in the pre-hash

### Requirement: Place order via OKX REST API

The `create_order()` SHALL POST to `/api/v5/trade/order` with OKX-compatible parameters and map the response to `OrderStatus`.

#### Scenario: Place market buy order
- **WHEN** `create_order()` is called with `OrderType::Market`, `OrderSide::Buy`, quantity `"100"`, symbol `"BTC-USDT-SWAP"`
- **THEN** the system SHALL POST to OKX with `{"instId":"BTC-USDT-SWAP","tdMode":"cross","side":"buy","ordType":"market","sz":"100"}`
- **AND** SHALL return `OrderStatus::Submitted` on OKX response `{"code":"0","data":[{"ordId":"123","state":"live"}]}`

#### Scenario: OKX error response
- **WHEN** OKX returns error `{"code":"51000","msg":"Insufficient margin"}`
- **THEN** the system SHALL return `Err(Error::Broker(...))` with the error message

### Requirement: Cancel order via OKX REST API

The `cancel_order()` SHALL POST to `/api/v5/trade/cancel-order`.

#### Scenario: Cancel existing order
- **WHEN** `cancel_order("123")` is called
- **THEN** the system SHALL POST to OKX with `{"instId":"BTC-USDT-SWAP","ordId":"123"}`
- **AND** return `Ok(())` on success response

### Requirement: Query order status

The `get_order()` SHALL GET `/api/v5/trade/order?instId=&ordId=`.

#### Scenario: Get filled order
- **WHEN** `get_order("123")` is called
- **THEN** the system SHALL query OKX and map `state: "filled"` to `OrderStatus::Filled`

### Requirement: Batch query orders (crash recovery)

The `get_orders()` SHALL GET `/api/v5/trade/orders-pending?instType=SWAP` for pending orders and verify each order by individual query.

#### Scenario: Get multiple orders
- **WHEN** `get_orders(&["123","456"])` is called
- **THEN** the system SHALL return a `Vec<OrderStatus>` with statuses for both orders

### Requirement: Query positions

The `get_positions()` SHALL GET `/api/v5/account/positions?instType=SWAP`.

#### Scenario: Get positions
- **WHEN** `get_positions(&["BTC-USDT-SWAP"])` is called
- **THEN** the system SHALL return `Vec<Position>` with current position data

### Requirement: Query account balance

The `get_account()` SHALL GET `/api/v5/account/balance`.

#### Scenario: Get account
- **WHEN** `get_account()` is called
- **THEN** the system SHALL return `AccountInfo` with total equity and cash balance

### Requirement: Credentials from environment variables

OkxBroker SHALL load API credentials from environment variables (`OKX_API_KEY`, `OKX_SECRET_KEY`, `OKX_PASSPHRASE`) via configuration.

#### Scenario: Missing credentials
- **WHEN** OkxBroker is initialized without API credentials
- **THEN** `connect()` SHALL return `Err` with missing credential error

### Requirement: Order type mapping

OkxBroker SHALL map between `OrderType` enum and OKX `ordType` strings.

#### Scenario: Market order mapping
- **WHEN** `OrderType::Market` is sent
- **THEN** the OKX request SHALL contain `"ordType":"market"`

#### Scenario: Limit order mapping
- **WHEN** `OrderType::Limit` is sent
- **THEN** the OKX request SHALL contain `"ordType":"limit"` and the `px` field

### Requirement: Query fills (成交明细) via OKX REST API

`OkxBroker` SHALL 提供 `get_fills()` 方法，GET `/api/v5/trade/fills`，返回用户在该时间范围内的每一笔成交明细。

`get_fills()` SHALL 接受以下参数：
- `inst_type: &str` — 产品类型，如 "SWAP"、"SPOT"
- `begin: i64` — 开始时间 (Unix 毫秒)
- `end: i64` — 结束时间 (Unix 毫秒)
- `limit: i32` — 返回条数上限

`get_fills()` SHALL 返回 `Result<Vec<FillInfo>, crate::Error>`，其中 `FillInfo` 为新增结构体，包含：

| 字段 | 类型 | 说明 |
|------|------|------|
| `inst_id` | `String` | 产品 ID |
| `trade_id` | `String` | 成交 ID |
| `order_id` | `String` | 订单 ID |
| `side` | `String` | 买卖方向 |
| `fill_px` | `Decimal` | 成交价格 |
| `fill_qty` | `Decimal` | 成交数量 |
| `fill_time` | `i64` | 成交时间 (Unix 毫秒) |
| `fee` | `Decimal` | 手续费 |
| `fee_ccy` | `String` | 手续费币种 |
| `pnl` | `Decimal` | 已实现盈亏 |
| `pos_side` | `String` | 持仓方向 |

#### Scenario: 查询指定时间范围的成交明细
- **WHEN** `get_fills("SWAP", 1710000000000, 1710086400000, 100)` 被调用
- **THEN** 系统 SHALL GET `/api/v5/trade/fills?instType=SWAP&begin=1710000000000&end=1710086400000&limit=100`
- **AND** SHALL 解析 OKX 响应 `{"code":"0","data":[...]}` 为 `Vec<FillInfo>`

#### Scenario: OKX 返回空成交数据
- **WHEN** 指定时间范围内无成交
- **THEN** `get_fills()` SHALL 返回空的 `Vec`

#### Scenario: OKX 返回错误
- **WHEN** OKX 返回 `{"code":"51001","msg":"Invalid parameter"}`
- **THEN** `get_fills()` SHALL 返回 `Err(Error::Broker(...))`

### Requirement: Query orders history via OKX REST API

`OkxBroker` SHALL 提供 `get_orders_history()` 方法，GET `/api/v5/trade/orders-history`，返回用户的历史订单。

`get_orders_history()` SHALL 接受以下参数：
- `inst_type: &str` — 产品类型
- `state: &str` — 订单状态筛选 ("filled", "canceled", "live" 等)，空字符串表示全部
- `begin: i64` — 开始时间 (Unix 毫秒)
- `end: i64` — 结束时间 (Unix 毫秒)
- `limit: i32` — 返回条数上限

`get_orders_history()` SHALL 返回 `Result<Vec<OrderHistoryInfo>, crate::Error>`，其中 `OrderHistoryInfo` 为新增结构体。

#### Scenario: 查询已成交历史订单
- **WHEN** `get_orders_history("SWAP", "filled", 1710000000000, 1710086400000, 100)` 被调用
- **THEN** 系统 SHALL GET `/api/v5/trade/orders-history?instType=SWAP&state=filled&begin=1710000000000&end=1710086400000&limit=100`

### Requirement: BrokerGateway 添加 as_any 方法

`BrokerGateway` trait SHALL 添加一个带默认实现的 `as_any()` 方法，返回 `&dyn std::any::Any`，用于 gRPC handler 在获取 broker 后 downcast 到具体类型调用专有方法。

默认实现 SHALL 返回 `self` 的 `&dyn Any` 引用。

#### Scenario: OkxBroker 可被 downcast
- **WHEN** gRPC handler 获取 broker 后调用 `broker.as_any().downcast_ref::<OkxBroker>()`
- **THEN** 返回 `Some(&OkxBroker)`（当 broker 确实是 OkxBroker 实例时）

#### Scenario: PaperBroker downcast 到 OkxBroker 失败
- **WHEN** gRPC handler 尝试将 PaperBroker downcast 为 OkxBroker
- **THEN** 返回 `None`，handler 返回 "not supported" 错误

