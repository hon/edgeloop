## 1. Rust 项目基础设施

- [x] 1.1 创建根 `Cargo.toml` workspace，引用 `trading-engine/core` crate
- [x] 1.2 创建 `src/trading-engine/core/Cargo.toml`，声明 crate 元信息与全量依赖
- [x] 1.3 更新 `.gitignore`，添加 Rust 构建产物 `target/` 相关规则

## 2. 核心类型定义

- [x] 2.1 创建 `state/` 模块：`order.rs` 定义 `OrderStatus`、`OrderStatusKind`、`CreateOrderParams`、`OrderSide`、`OrderType`
- [x] 2.2 创建 `state/position.rs` 定义 `Position` 结构体
- [x] 2.3 创建 `state/account.rs` 定义 `AccountInfo` 结构体
- [x] 2.4 创建 `market_type.rs` 定义 `MarketType` 枚举（含 `Display` trait 实现）

## 3. Broker 框架骨架

- [x] 3.1 创建 `broker/mod.rs` 定义 `BrokerGateway` trait 和 `BrokerCapabilities` 结构体
- [x] 3.2 创建 `broker/registry.rs` 定义 `BrokerRegistry` 骨架（结构体 + 注册/获取方法签名）

## 4. Protobuf 定义与编译

- [x] 4.1 创建 `proto/trading-engine.proto`，定义 `TradingEngine` gRPC 服务及所有 Request/Reply 消息
- [x] 4.2 创建 `build.rs`，使用 prost-build + tonic-build 编译 proto

## 5. 模块组织与验证

- [x] 5.1 创建 `lib.rs`，声明所有模块（state、broker、engine、pg、telemetry、pb），pb 模块通过 `tonic::include_proto!` 引入
- [x] 5.2 创建骨架模块：`engine/mod.rs`、`engine/risk.rs`、`pg/mod.rs`、`telemetry/mod.rs`
- [x] 5.3 执行 `cargo build` 验证全部编译通过
