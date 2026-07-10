## Why

系统目前仅有 PaperBroker（模拟交易所），无法连接真实交易所。Phase 3 的目标是实现 OKX 交易所的实盘 Adapter，使系统可以通过 OKX REST API v5 执行真实交易。这是从模拟盘到实盘的关键一步。

## What Changes

- **新增** `src/trading-engine/core/src/broker/okx.rs` — `OkxBroker` 结构体，实现 `BrokerGateway` trait，通过 OKX REST API v5 通信
- **新增** HMAC-SHA256 签名认证模块（`OkxAuth`），符合 OKX API 安全规范
- **新增** OKX REST 响应解析：OKX 订单状态 → 标准 `OrderStatus`，OKX 错误码 → 统一 `Error`
- **新增** `create_okx_broker()` 工厂函数，注册到 `BrokerRegistry`
- **新增** 依赖：`reqwest`（HTTP 客户端）、`hmac`/`sha2`/`base64`（签名）
- **新增** 测试：mock HTTP server 验证所有 7 个 BrokerGateway 方法
- **新增** `config/markets.json` brokers 段中 OKX 配置

## Capabilities

### New Capabilities

- `okx-broker`: OKX 交易所实盘 Adapter，通过 `BrokerGateway` trait 统一接口提供下单、撤单、查单、持仓查询、账户查询能力

### Modified Capabilities

-（无需修改现有能力，OkxBroker 是新增实现，不改变 BrokerGateway trait）

## Impact

- `src/trading-engine/core/src/broker/okx.rs` — 新增（~400 行 OKX API 实现）
- `src/trading-engine/core/src/broker/mod.rs` — 新增 `pub mod okx;` 导出
- `src/trading-engine/core/src/broker/registry.rs` — 注册 `create_okx_broker` 工厂
- `Cargo.toml`（workspace）— 新增 `reqwest`、`hmac`、`sha2`、`base64` 依赖
- `src/trading-engine/core/Cargo.toml` — 引用 workspace 依赖
- `src/trading-engine/core/tests/okx_broker.rs` — 新增集成测试（~200 行）
