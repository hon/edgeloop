## ADDED Requirements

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
