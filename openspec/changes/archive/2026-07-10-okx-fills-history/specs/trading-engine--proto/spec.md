## ADDED Requirements

### Requirement: GetFills RPC 定义

系统 SHALL 在 `TradingEngine` gRPC 服务中新增 `GetFills` RPC 方法。

服务定义更新为 7 个 RPC：

| RPC | 请求类型 | 响应类型 |
|-----|---------|---------|
| (现有 5 个不变) | — | — |
| `GetFills` | `GetFillsRequest` | `FillsReply` |
| `GetOrdersHistory` | `GetOrdersHistoryRequest` | `OrdersHistoryReply` |

#### Scenario: 服务定义包含全部 7 个 RPC
- **WHEN** 编译 `proto/trading-engine.proto`
- **THEN** tonic-build 生成包含 7 个 RPC 方法的 `TradingEngine` server trait 和 client struct

### Requirement: GetFillsRequest / FillInfo / FillsReply 消息结构

`GetFillsRequest` 消息 SHALL 包含：
- `exchange: string` — 交易所标识 (必填)
- `inst_type: string` — 产品类型，如 "SWAP"、"SPOT"，默认 "SWAP"
- `begin: int64` — 开始时间 (Unix 毫秒，可选)
- `end: int64` — 结束时间 (Unix 毫秒，可选)
- `limit: int32` — 返回条数上限，默认 100，最大 100

`FillInfo` 消息 SHALL 包含：

| 字段 | proto 类型 | 说明 |
|------|-----------|------|
| `inst_id` | `string` | 产品 ID (如 BTC-USDT-SWAP) |
| `trade_id` | `string` | 成交 ID |
| `order_id` | `string` | 订单 ID |
| `side` | `string` | 买卖方向 (buy/sell) |
| `fill_px` | `string` | 成交价格 |
| `fill_qty` | `string` | 成交数量 |
| `fill_time` | `int64` | 成交时间 (Unix 毫秒) |
| `fee` | `string` | 手续费 |
| `fee_ccy` | `string` | 手续费币种 |
| `pnl` | `string` | 已实现盈亏 (仅平仓单有值) |
| `pos_side` | `string` | 持仓方向 (long/short) |

`FillsReply` 消息 SHALL 包含：
- `fills: repeated FillInfo` — 成交明细列表

#### Scenario: 查询成交明细
- **WHEN** 客户端发送 `GetFillsRequest` 指定 exchange="OKX", begin=1710000000000, end=1710086400000
- **THEN** 服务端返回该时间范围内的成交明细列表

### Requirement: GetOrdersHistory RPC 消息结构

`GetOrdersHistoryRequest` 消息 SHALL 包含：
- `exchange: string` — 交易所标识
- `inst_type: string` — 产品类型，默认 "SWAP"
- `state: string` — 订单状态筛选 ("filled", "canceled", "live" 等，可选)
- `begin: int64` — 开始时间 (Unix 毫秒，可选)
- `end: int64` — 结束时间 (Unix 毫秒，可选)
- `limit: int32` — 返回条数上限，默认 100

`OrderHistoryInfo` 消息 SHALL 包含：

| 字段 | proto 类型 | 说明 |
|------|-----------|------|
| `inst_id` | `string` | 产品 ID |
| `order_id` | `string` | 订单 ID |
| `side` | `string` | 买卖方向 |
| `order_type` | `string` | 订单类型 |
| `sz` | `string` | 委托数量 |
| `fill_sz` | `string` | 已成交数量 |
| `avg_px` | `string` | 成交均价 |
| `state` | `string` | 订单状态 |
| `c_time` | `int64` | 创建时间 (Unix 毫秒) |
| `u_time` | `int64` | 更新时间 (Unix 毫秒) |
| `pnl` | `string` | 已实现盈亏 |

`OrdersHistoryReply` 消息 SHALL 包含：
- `orders: repeated OrderHistoryInfo`

#### Scenario: 查询已成交历史订单
- **WHEN** 客户端发送 `GetOrdersHistoryRequest` 指定 exchange="OKX", state="filled"
- **THEN** 服务端返回所有已成交历史订单
