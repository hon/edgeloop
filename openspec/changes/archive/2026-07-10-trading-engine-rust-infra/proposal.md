## Why

edgeloop 的订单执行层是目前架构中唯一尚未实现的核心领域。`broker-gateway-architecture.md` 规划了 Rust 优先的 Phase 2.3 路线，而当前 `src/trading-engine/` 仅为 `.gitkeep`。本项目首次引入 Rust，需先搭建 Rust 项目基础设施——包括 Cargo workspace、核心类型定义、protobuf gRPC 服务契约、构建流水线——为后续状态机、PaperBroker、风控链等模块奠定基础。

## What Changes

1. **根 Cargo.toml** — 创建 Rust workspace，收录 `trading-engine/core` crate
2. **trading-engine/core Cargo.toml** — 定义 Rust crate 元信息及依赖（tonic、prost、rust_decimal、tokio、chrono、serde 等）
3. **核心类型模块** — `OrderStatus`、`OrderSide`、`OrderType`、`CreateOrderParams`、`Position`、`AccountInfo`、`MarketType`、`BrokerCapabilities` 等标准化的领域类型
4. **protobuf 服务定义** — `TradingEngine` gRPC 服务（ExecuteOrder、CancelOrder、GetOrder、GetPositions、GetAccount 五个 RPC）及对应消息类型
5. **build.rs** — protobuf 编译脚本（prost-build + tonic-build）
6. **.gitignore** — 添加 Rust 构建产物 `target/` 目录
7. **lib.rs 模块导出** — 组织 `state`、`broker`、`engine`、`pb`、`pg`、`telemetry` 等模块骨架（模块体可为空或 TODO 占位）

## Capabilities

### New Capabilities

- `trading-engine--core-types`: 交易引擎核心类型定义，包括订单状态（OrderStatus/OrderStatusKind）、订单参数（CreateOrderParams）、持仓（Position）、账户（AccountInfo）、市场类型（MarketType）、交易能力声明（BrokerCapabilities）。这些类型是后续所有交易功能的基础契约。
- `trading-engine--proto`: TradingEngine gRPC 服务定义（protobuf），涵盖 ExecuteOrder/CancelOrder/GetOrder/GetPositions/GetAccount 五组 RPC 及对应的 Request/Reply 消息结构。作为 TS 编排层与 Rust 引擎的跨语言契约。

### Modified Capabilities

- `global/broker-gateway-architecture`: 架构规范已有完整设计。本变更实施其中 Phase 2.3a 部分——即 Rust 项目骨架 + 核心类型 + proto 定义。后续 Phase 2.3b~f、2.4、3 继续补充。

## Impact

| 影响项 | 说明 |
|--------|------|
| 新增目录 `src/trading-engine/core/` | Rust crate 根目录，含 `src/`、`proto/`、`build.rs` |
| 新增文件 `Cargo.toml`（根） | Rust workspace 声明 |
| 新增文件 `target/`（构建产物） | `cargo build` 输出，加入 `.gitignore` |
| 修改 `.gitignore` | 添加 Rust 构建产物忽略规则 |
| 修改 `ecosystem.config.js` | 添加 trading-engine 进程占位（可选，根据实际情况） |
| 零影响 | 不修改任何现有 TypeScript/JS 代码，不改变现有服务行为 |
