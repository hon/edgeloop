## ADDED Requirements

### Requirement: TradingEngine gRPC 服务定义

系统 SHALL 在 `proto/trading-engine.proto` 中定义一个 `TradingEngine` gRPC 服务。

服务 SHALL 包含以下 RPC 方法：

| RPC | 请求类型 | 响应类型 | 说明 |
|-----|---------|---------|------|
| `ExecuteOrder` | `ExecuteOrderRequest` | `OrderReply` | 执行下单 |
| `CancelOrder` | `CancelOrderRequest` | `CancelReply` | 撤单 |
| `GetOrder` | `GetOrderRequest` | `OrderReply` | 查询订单状态 |
| `GetPositions` | `GetPositionsRequest` | `PositionsReply` | 查询持仓 |
| `GetAccount` | `GetAccountRequest` | `AccountReply` | 查询账户信息 |

#### Scenario: 服务定义包含全部 5 个 RPC
- **WHEN** 编译 `proto/trading-engine.proto`
- **THEN** tonic-build 生成包含 5 个 RPC 方法的 `TradingEngine` server trait 和 client struct

### Requirement: ExecuteOrder 消息结构

`ExecuteOrderRequest` 消息 SHALL 包含以下字段：

| 字段 | 类型 | proto 类型 | 说明 |
|------|------|-----------|------|
| `exchange` | `string` | `string` | 交易所标识 |
| `symbol` | `string` | `string` | 标的 ID |
| `side` | `OrderSide` | `enum` | 买卖方向 |
| `order_type` | `OrderType` | `enum` | 订单类型 |
| `quantity` | `string` | `string` | 数量（Decimal 序列化为字符串） |
| `price` | `optional string` | `optional string` | 价格（市价单不传） |
| `client_order_id` | `string` | `string` | 客户端幂等键 |

#### Scenario: ExecuteOrderRequest 完整构造
- **WHEN** 构造 `ExecuteOrderRequest` 消息并序列化
- **THEN** 所有字段正确编码，proto 兼容

### Requirement: OrderReply 消息结构

`OrderReply` 消息 SHALL 包含以下字段：

| 字段 | 类型 | proto 类型 | 说明 |
|------|------|-----------|------|
| `order_id` | `string` | `string` | 系统内部订单 ID |
| `client_order_id` | `string` | `string` | 客户端幂等键（回显） |
| `exchange_order_id` | `string` | `string` | 交易所订单 ID |
| `status` | `OrderStatus` | `enum` | 订单状态 |
| `filled_qty` | `string` | `string` | 已成交数量 |
| `avg_price` | `string` | `string` | 成交均价 |
| `created_at` | `int64` | `int64` | Unix 毫秒时间戳 |

#### Scenario: OrderReply 完整构造
- **WHEN** 构造 `OrderReply` 消息
- **THEN** 所有字段正确编码，proto 兼容

### Requirement: Cancel 相关消息

`CancelOrderRequest` 消息 SHALL 包含：
- `order_id: string` — 系统内部订单 ID
- `exchange: string` — 交易所标识

`CancelReply` 消息 SHALL 包含：
- `success: bool` — 是否成功
- `exchange_order_id: string` — 交易所订单 ID

#### Scenario: CancelOrderRequest 构造
- **WHEN** 构造 `CancelOrderRequest` 消息
- **THEN** 正确编码 order_id 和 exchange

### Requirement: GetOrder 消息

`GetOrderRequest` 消息 SHALL 包含：
- `order_id: string` — 系统内部订单 ID

响应复用 `OrderReply`。

#### Scenario: GetOrderRequest 构造
- **WHEN** 构造 `GetOrderRequest` 消息
- **THEN** 正确编码 order_id

### Requirement: Positions 相关消息

`GetPositionsRequest` 消息 SHALL 包含：
- `exchange: string` — 交易所标识
- `symbols: repeated string` — 标的列表（空=查询所有）

`PositionInfo` 消息 SHALL 包含：

| 字段 | proto 类型 | 说明 |
|------|-----------|------|
| `symbol` | `string` | 标的 ID |
| `quantity` | `string` | 持仓数量 |
| `avg_entry_price` | `string` | 平均入场价 |
| `current_price` | `string` | 当前市价 |
| `unrealized_pnl` | `string` | 未实现盈亏 |
| `margin` | `string` | 占用保证金 |

`PositionsReply` 消息 SHALL 包含：
- `positions: repeated PositionInfo` — 持仓列表

#### Scenario: GetPositionsRequest 构造
- **WHEN** 构造 `GetPositionsRequest` 消息，symbols 留空
- **THEN** 请求语义为查询该交易所所有持仓

### Requirement: Account 相关消息

`GetAccountRequest` 消息 SHALL 包含：
- `exchange: string` — 交易所标识

`AccountReply` 消息 SHALL 包含：

| 字段 | proto 类型 | 说明 |
|------|-----------|------|
| `total_equity` | `string` | 总权益 |
| `cash_balance` | `string` | 现金余额 |
| `frozen` | `string` | 冻结资金 |
| `margin_used` | `string` | 已用保证金 |
| `margin_available` | `string` | 可用保证金 |

#### Scenario: GetAccountRequest 构造
- **WHEN** 构造 `GetAccountRequest` 消息
- **THEN** 正确编码 exchange

### Requirement: 枚举类型定义

proto 文件中 SHALL 定义以下枚举：

`OrderSide` 枚举：
- `ORDER_SIDE_UNSPECIFIED` = 0
- `ORDER_SIDE_BUY` = 1
- `ORDER_SIDE_SELL` = 2

`OrderType` 枚举：
- `ORDER_TYPE_UNSPECIFIED` = 0
- `ORDER_TYPE_MARKET` = 1
- `ORDER_TYPE_LIMIT` = 2
- `ORDER_TYPE_STOP_MARKET` = 3
- `ORDER_TYPE_STOP_LIMIT` = 4

`OrderStatus` 枚举：
- `ORDER_STATUS_UNSPECIFIED` = 0
- `ORDER_STATUS_PENDING` = 1
- `ORDER_STATUS_SUBMITTED` = 2
- `ORDER_STATUS_PARTIAL_FILL` = 3
- `ORDER_STATUS_FILLED` = 4
- `ORDER_STATUS_REJECTED` = 5
- `ORDER_STATUS_CANCELLED` = 6
- `ORDER_STATUS_EXPIRED` = 7

`MarketType` 枚举：
- `MARKET_TYPE_UNSPECIFIED` = 0
- `MARKET_TYPE_CRYPTO` = 1
- `MARKET_TYPE_A_STOCK` = 2
- `MARKET_TYPE_FOREX` = 3
- `MARKET_TYPE_FUTURES` = 4

#### Scenario: 枚举值首字母大写且使用全大写命名
- **WHEN** protobuf 编译生成的 Rust 代码引用枚举值
- **THEN** 遵循 protobuf 命名惯例（如 `OrderSide::Buy`，prost 会转为 PascalCase）

### Requirement: proto 包名与 go_package

proto 文件 SHALL 使用以下包配置：
- `package trading_engine;`
- `option go_package = "trading-engine/v1;tradingenginev1";`（虽不使用 Go，但保持 proto 惯例）

#### Scenario: 包名正确
- **WHEN** 编译 proto 文件
- **THEN** prost 生成 `trading_engine` 模块

### Requirement: build.rs 编译 proto

`build.rs` SHALL 使用 prost-build + tonic-build 编译 `proto/trading-engine.proto`。

生成的 Rust 代码 SHALL 输出到 `OUT_DIR` 标准位置，lib.rs 通过 `tonic::include_proto!("trading_engine")` 引用。

#### Scenario: cargo build 生成 pb 代码
- **WHEN** 执行 `cargo build`
- **THEN** proto 被编译为 Rust 代码，编译成功
