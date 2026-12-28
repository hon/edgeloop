# 共享层 — gRPC 服务契约

> gRPC 服务契约定义，记录 `src/shared/proto/` 包的设计与架构决策。proto 文件作为跨层/跨语言通信的契约标准，当前 HTTP 做传输（Phase 2），计划 Phase 3+ 升级为真正的 gRPC。

## Purpose

定义 `src/shared/proto/` 的 gRPC 服务契约、消息类型与格式约定，作为跨层/跨语言通信的权威契约标准。当前 Phase 2 使用 HTTP 手动映射，计划 Phase 3+ 升级为 gRPC。

## Requirements

### Requirement: gRPC 服务与消息契约

`engine.proto`（包 `edgeloop.engine`）SHALL 定义 `ExecuteOrder` 和 `GetPositions` RPC；`scan.proto`（包 `edgeloop.scanner`）SHALL 定义 `Scan` RPC。所有金额/数量 SHALL 使用 `string` decimal 格式，交易对格式为 `EXCHANGE:BASE/QUOTE`，时间戳使用 Unix 毫秒 `int64`。

#### Scenario: 下单契约字段映射
- **WHEN** TypeScript 侧调用 `ExecuteOrder` 契约对应的接口
- **THEN** 请求与响应字段与 `OrderRequest` / `OrderResponse` 消息一一对应（snake_case → camelCase）

### Requirement: proto 格式规范

所有 `.proto` 文件 SHALL 使用 `syntax = "proto3"`，无外部 import（自包含），字段使用 `snake_case` 且编号从 1 开始连续递增，仅使用 protobuf 原语：`string`、`int64`、`bytes`、`repeated`、`map`、`optional`。

#### Scenario: 定义新消息字段
- **WHEN** 向 `.proto` 文件新增消息字段
- **THEN** 字段使用 `snake_case`、编号连续递增，且不引入外部 import

## 服务定义

### TradingEngine 服务

定义在 `engine.proto`，包 `edgeloop.engine`。包含两个 RPC。

| RPC | 请求 | 响应 | 说明 |
|-----|------|------|------|
| `ExecuteOrder` | `OrderRequest` | `OrderResponse` | 执行下单操作 |
| `GetPositions` | `PositionRequest` | `PositionResponse` | 查询持仓列表 |

所有金额/数量使用 `string` decimal 格式避免浮点精度问题。

### Scanner 服务

定义在 `scan.proto`，包 `edgeloop.scanner`。包含一个 RPC。

| RPC | 请求 | 响应 | 说明 |
|-----|------|------|------|
| `Scan` | `ScanRequest` | `ScanResponse` | 执行扫描，返回匹配标的 |

交易对格式使用 `EXCHANGE:BASE/QUOTE`（如 `ALPACA:BTC/USD`）。时间戳使用 Unix 毫秒 `int64`。

## 消息类型

### engine 包

- `OrderRequest` — `symbol`, `side`, `type`, `quantity`, 可选 `price`
- `OrderResponse` — `order_id`, `status`, `filled_quantity`
- `PositionRequest` — `symbols` (repeated)
- `Position` — `symbol`, `quantity`, `avg_price`
- `PositionResponse` — `positions` (repeated Position)

### scanner 包

- `ScanRequest` — `source`, `symbols`, `interval`, `from`, `to`, `rules` (repeated ScanRuleConfig)
- `ScanRuleConfig` — `type` + `params` (JSON bytes)
- `ScanResponse` — `matched` (repeated MatchedSymbol)
- `MatchedSymbol` — `symbol`, `name`, `interval`, `evidence` (map), `meta` (bytes)

## 架构约定

### 契约优先

proto 文件作为权威契约标准。TypeScript 侧接口签名与 proto 消息一一对应（snake_case → camelCase 映射）。

### 分阶段演进

| 阶段 | 传输层 | 状态 |
|------|--------|------|
| Phase 2 | HTTP（手动映射） | ✅ 当前 |
| Phase 3+ | gRPC（`buf` + `ts-proto` 自动生成） | 📅 计划 |

详见 ADR-004。

## 格式规范

- 所有 `.proto` 文件使用 `syntax = "proto3"`
- 无外部 import（自包含）
- 字段使用 `snake_case`，编号从 1 开始连续递增
- 仅使用 protobuf 原语：`string`, `int64`, `bytes`, `repeated`, `map`, `optional`
