## ADDED Requirements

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
