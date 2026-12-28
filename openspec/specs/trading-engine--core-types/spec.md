

## Purpose

trading-engine 核心订单、持仓、账户与市场类型定义。

## Requirements

### Requirement: OrderStatus 枚举

系统 SHALL 定义一个 `OrderStatus` 枚举，覆盖所有市场（数字货币、A 股、外汇等）的标准订单状态。

枚举变体 SHALL 包括：
- `Pending` — 风控预检中，尚未到达交易所
- `Submitted { exchange_order_id: String }` — 已提交至交易所
- `PartialFill { filled_qty: Decimal, remaining_qty: Decimal }` — 部分成交
- `Filled { filled_qty: Decimal, avg_price: Decimal }` — 全部成交
- `Rejected { reason: String, exchange_code: Option<String> }` — 被交易所拒绝
- `Cancelled` — 已撤销
- `Expired` — 过期

#### Scenario: 所有变体可 match
- **WHEN** 代码 match `OrderStatus` 枚举的所有变体
- **THEN** 编译器不产生 non-exhaustive patterns 警告

### Requirement: OrderStatusKind 判别枚举

系统 SHALL 定义一个 `OrderStatusKind` 枚举，作为 `OrderStatus` 变体的非判等分组依据。

`OrderStatus` SHALL 提供 `fn kind(&self) -> OrderStatusKind` 方法，返回对应的 `OrderStatusKind` 变体。

#### Scenario: kind() 返回正确的判别
- **WHEN** 对 `OrderStatus::Pending` 调用 `.kind()`
- **THEN** 返回 `OrderStatusKind::Pending`
- **WHEN** 对 `OrderStatus::Filled { .. }` 调用 `.kind()`
- **THEN** 返回 `OrderStatusKind::Filled`

### Requirement: OrderSide 枚举

系统 SHALL 定义 `OrderSide` 枚举，包含 `Buy` 和 `Sell` 两个变体。

#### Scenario: 买卖方向可 match
- **WHEN** 代码 match `OrderSide`
- **THEN** 编译器不产生 non-exhaustive patterns 警告

### Requirement: OrderType 枚举

系统 SHALL 定义 `OrderType` 枚举，SHALL 包含以下变体：
- `Market` — 市价单
- `Limit` — 限价单
- `StopMarket` — 止损市价单
- `StopLimit` — 止损限价单

#### Scenario: 订单类型可 match
- **WHEN** 代码 match `OrderType`
- **THEN** 编译器不产生 non-exhaustive patterns 警告

### Requirement: CreateOrderParams 结构体

系统 SHALL 定义 `CreateOrderParams` 结构体，包含以下字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| `symbol` | `String` | 标的 ID（如 "BTC-USDT-SWAP" / "600519" / "EUR/USD"） |
| `side` | `OrderSide` | 买卖方向 |
| `order_type` | `OrderType` | 订单类型 |
| `quantity` | `Decimal` | 数量 |
| `price` | `Option<Decimal>` | 价格（市价单为 None） |
| `client_order_id` | `String` | 客户端幂等键 |
| `options` | `HashMap<String, Value>` | 市场特有参数 |

#### Scenario: 创建市价单
- **WHEN** 创建 `CreateOrderParams` 时 `order_type = Market` 且 `price = None`
- **THEN** 结构体构造成功

#### Scenario: 创建限价单必须含价格
- **WHEN** 创建 `CreateOrderParams` 时 `order_type = Limit` 且 `price = Some(..)`
- **THEN** 结构体构造成功

### Requirement: Position 结构体

系统 SHALL 定义 `Position` 结构体，表示持仓信息，SHALL 包含以下字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| `symbol` | `String` | 标的 ID |
| `quantity` | `Decimal` | 持仓数量（正=多头，负=空头） |
| `avg_entry_price` | `Decimal` | 平均入场价格 |
| `current_price` | `Decimal` | 当前市价 |
| `unrealized_pnl` | `Decimal` | 未实现盈亏 |
| `margin` | `Decimal` | 占用保证金 |

#### Scenario: 创建多头持仓
- **WHEN** 创建 `Position` 时 quantity 为正数
- **THEN** 结构体构造成功，明确表示多头

### Requirement: AccountInfo 结构体

系统 SHALL 定义 `AccountInfo` 结构体，表示账户信息，SHALL 包含以下字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| `total_equity` | `Decimal` | 总权益 |
| `cash_balance` | `Decimal` | 现金余额 |
| `frozen` | `Decimal` | 冻结资金 |
| `margin_used` | `Decimal` | 已用保证金 |
| `margin_available` | `Decimal` | 可用保证金 |

#### Scenario: 查询账户返回完整信息
- **WHEN** 创建 `AccountInfo` 结构体
- **THEN** 所有字段均已填充

### Requirement: MarketType 枚举

系统 SHALL 定义 `MarketType` 枚举，SHALL 包含以下变体：
- `Crypto` — 数字货币（7×24 交易，永续/交割合约）
- `AStock` — A 股（有休市有午休，T+1，融券受限）
- `Forex` — 外汇（24h 分时段，保证金交易，隔夜利息）
- `Futures` — 期货（国内/国际），交割日制度

`MarketType` SHALL 实现 `Display` trait，返回人类可读名称。

#### Scenario: 显示市场类型
- **WHEN** 格式化 `MarketType::Crypto`
- **THEN** 输出 "Crypto"

### Requirement: BrokerCapabilities 结构体

系统 SHALL 定义 `BrokerCapabilities` 结构体，声明交易所/交易商的能力：

| 字段 | 类型 | 说明 |
|------|------|------|
| `exchange` | `&'static str` | 交易所名称 |
| `market_type` | `MarketType` | 市场类型 |
| `supported_order_types` | `&'static [OrderType]` | 支持的订单类型列表 |
| `supports_cancel` | `bool` | 是否支持撤单 |
| `supports_batch_query` | `bool` | 是否支持批量查询 |
| `supports_websocket_update` | `bool` | 是否支持 WebSocket 状态推送 |
| `max_leverage` | `u32` | 最大杠杆倍数 |
| `min_order_quantity` | `Decimal` | 最小下单数量 |
| `requires_price_precision` | `u32` | 价格精度（小数位数） |
| `requires_quantity_precision` | `u32` | 数量精度（小数位数） |

#### Scenario: 构造能力声明
- **WHEN** 创建 `BrokerCapabilities` 结构体
- **THEN** 所有字段均已填充，结构体可在 `static` 上下文中使用

### Requirement: 所有公开类型实现 Send + Sync

系统 SHALL 确保所有跨模块传递的公开类型自动满足 `Send + Sync` trait 约束。

#### Scenario: 跨线程传递
- **WHEN** 将 `Position` 或 `AccountInfo` 包装在 `Arc` 中跨线程传递
- **THEN** 编译器不产生 `Send`/`Sync` 相关报错

### Requirement: 所有公开类型实现 Debug + Clone + PartialEq

系统 SHALL 确保 `OrderStatus`、`OrderSide`、`OrderType`、`MarketType`、`Position`、`AccountInfo`、`BrokerCapabilities` SHALL derive `Debug`、`Clone`、`PartialEq`。

`CreateOrderParams` SHALL derive `Debug`、`Clone`。

#### Scenario: 类型可打印
- **WHEN** 使用 `println!("{:?}", order_status)`
- **THEN** 编译器允许，输出可读的调试信息
