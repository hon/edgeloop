# 共享层 — gRPC 服务契约

> 记录 `src/shared/proto/` 的 gRPC 服务定义和架构决策。proto 文件作为跨层/跨语言通信的契约标准，目前 HTTP 做传输（Phase 2），计划 Phase 3+ 升级为真正的 gRPC。

## ADDED Requirements

### Requirement: TradingEngine 服务定义

系统 SHALL 在 `engine.proto` 中定义交易引擎的 gRPC 服务契约，包含下单和持仓查询两个 RPC。

**包:** `edgeloop.engine`

#### Scenario: ExecuteOrder RPC

- **WHEN** 客户端调用 `ExecuteOrder` 传入 `OrderRequest`
- **THEN** 系统返回 `OrderResponse`，包含订单 ID、状态、已成交数量
- **AND** `OrderRequest` 包含 `symbol`, `side`, `type`, `quantity`, 可选 `price` 字段
- **AND** 所有金额/数量使用 `string` decimal 格式避免浮点精度问题

#### Scenario: GetPositions RPC

- **WHEN** 客户端调用 `GetPositions` 传入 `PositionRequest`
- **THEN** 系统返回 `PositionResponse`，包含重复的 `Position` 列表
- **AND** 空 `symbols` 列表表示查询全部持仓
- **AND** 每个 `Position` 包含 `symbol`, `quantity`, `avg_price` decimal string 字段

### Requirement: Scanner 服务定义

系统 SHALL 在 `scan.proto` 中定义扫描器的 gRPC 服务契约，包含执行扫描 RPC。

**包:** `edgeloop.scanner`

#### Scenario: Scan RPC

- **WHEN** 客户端调用 `Scan` 传入 `ScanRequest`
- **THEN** 系统返回 `ScanResponse`，包含重复的 `MatchedSymbol` 列表
- **AND** `ScanRequest` 包含 `source`, `symbols`, `interval`, `from`, `to`, `rules` 参数
- **AND** `rules` 为 `ScanRuleConfig` 重复字段（`type` + `params` JSON bytes）
- **AND** `MatchedSymbol` 包含 `symbol`, `name`, `interval`, `evidence` map, `meta` bytes
- **AND** 交易对格式使用 `EXCHANGE:BASE/QUOTE`（如 `ALPACA:BTC/USD`）
- **AND** 时间戳使用 Unix 毫秒 `int64`

### Requirement: 契约优先的架构约定

系统 SHALL 遵循"proto 做契约、HTTP 做传输"的分阶段演进架构（参见 ADR-004）。

#### Scenario: 当前阶段（Phase 2）HTTP 传输

- **WHEN** 在当前 Phase 2 阶段使用 proto 定义的服务
- **THEN** TypeScript 侧的接口签名 SHALL 与 proto 消息一一对应（snake_case → camelCase 映射）
- **AND** 实际通信通过 HTTP Client 调用，而非 gRPC

#### Scenario: 未来阶段（Phase 3+）gRPC 升级

- **WHEN** 未来 Phase 3+ 升级到 gRPC 传输
- **THEN** 通过 `buf` + `ts-proto` 从 `.proto` 文件自动生成 TypeScript 类型
- **AND** 可复用已有的 proto 定义，无需修改契约

### Requirement: 跨项目共享

proto 文件 SHALL 保持自包含，不依赖外部 proto 导入，仅使用 protobuf 原语类型。

#### Scenario: 无外部依赖

- **WHEN** 检查 `engine.proto` 和 `scan.proto` 的 import 语句
- **THEN** 两个文件均不包含 `import` 语句，仅使用 `string`, `int64`, `bytes`, `repeated`, `map`, `optional` 原语

#### Scenario: proto3 语法

- **WHEN** 检查 proto 文件的语法声明
- **THEN** 所有文件使用 `syntax = "proto3"`

### Requirement: 消息类型清单

系统 SHALL 定义以下 9 个消息类型，分属两个服务包。

#### Scenario: engine 包消息

- **WHEN** 配置交易引擎通信
- **THEN** 以下消息类型可用：`OrderRequest`, `OrderResponse`, `PositionRequest`, `Position`, `PositionResponse`

#### Scenario: scanner 包消息

- **WHEN** 配置扫描器通信
- **THEN** 以下消息类型可用：`ScanRequest`, `ScanRuleConfig`, `ScanResponse`, `MatchedSymbol`

### Requirement: 命名约定

proto 定义 SHALL 遵循项目的全局命名约定。

#### Scenario: snake_case 字段名

- **WHEN** 定义 proto 消息字段
- **THEN** 字段名使用 `snake_case`（如 `order_id`, `filled_quantity`）
- **AND** TypeScript 层映射为 `camelCase`（如 `orderId`, `filledQuantity`）

#### Scenario: 字段编号

- **WHEN** 分配 proto 字段编号
- **THEN** 从 1 开始连续递增，预留可选字段使用高编号
