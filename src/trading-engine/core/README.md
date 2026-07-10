# trading-engine-core

> Edgeloop 交易引擎核心库。提供订单状态机、风控检查链、Broker Adapter 框架及 gRPC 跨语言通信。

## 快速开始

```rust
use trading_engine_core::state::{
    OrderSide, OrderType, OrderStatus, CreateOrderParams,
};
use trading_engine_core::market_type::MarketType;

let params = CreateOrderParams {
    symbol: "BTC-USDT-SWAP".to_string(),
    side: OrderSide::Buy,
    order_type: OrderType::Market,
    quantity: rust_decimal::Decimal::new(100, 2), // 100 USDT
    price: None,
    client_order_id: uuid::Uuid::new_v4().to_string(),
    options: std::collections::HashMap::new(),
};

let market = MarketType::Crypto;
assert_eq!(market.to_string(), "Crypto");
```

## API 概览

### 核心类型 (`state`)

| 导出 | 类型 | 说明 |
|------|------|------|
| `OrderStatus` | `enum` | 标准订单状态（Pending/Submitted/PartialFill/Filled/Rejected/Cancelled/Expired） |
| `OrderStatusKind` | `enum` | 订单状态判别枚举（用于状态机前置条件检查） |
| `CreateOrderParams` | `struct` | 下单参数（符号、方向、类型、数量、价格、幂等键） |
| `OrderSide` | `enum` | 买卖方向（Buy/Sell） |
| `OrderType` | `enum` | 订单类型（Market/Limit/StopMarket/StopLimit） |
| `Position` | `struct` | 持仓信息（数量、均价、未实现盈亏） |
| `AccountInfo` | `struct` | 账户信息（总权益、现金、保证金） |

### 市场类型 (`market_type`)

| 导出 | 类型 | 说明 |
|------|------|------|
| `MarketType` | `enum` | 市场类型（Crypto/AStock/Forex/Futures） |

### Broker 框架 (`broker`)

| 导出 | 类型 | 说明 |
|------|------|------|
| `BrokerGateway` | `trait` | 交易所/交易商统一接口（下单、撤单、查单、持仓、账户） |
| `BrokerCapabilities` | `struct` | Broker 能力声明（支持的订单类型、精度、杠杆等） |
| `BrokerRegistry` | `struct` | 工厂注册表 + 已初始化 Adapter 实例缓存 |
| `PaperBroker` | `struct` | 内存撮合模拟交易所（Crypto/A-Stock/Forex） |
| `PaperBrokerConfig` | `struct` | PaperBroker 配置（market_type / initial_equity） |
| `create_paper_broker()` | `fn` | 工厂函数，兼容 BrokerRegistry::register() 签名 |
| `OkxBroker` | `struct` | OKX 交易所实盘 Adapter（通过 REST API v5 通信） |
| `OkxBrokerConfig` | `struct` | OKX Broker 配置（API Key/Secret/Passphrase/base_url） |
| `OkxAuth` | `struct` | HMAC-SHA256 签名认证生成器 |
| `create_okx_broker()` | `fn` | OkxBroker 工厂函数，兼容 BrokerRegistry::register() 签名 |

### 引擎 (`engine`)

| 导出 | 类型 | 说明 |
|------|------|------|
| `OrderStateMachine` | `struct` | 订单状态机（Pending → Submitted → Filled / Rejected / Cancelled / Expired） |
| `OrderEvent` | `enum` | 状态机输入事件（Submit / Reject / Fill / PartialFill / Cancel / Expire） |
| `OrderManager` | `struct` | 订单管理器（下单编排、风控预检、状态更新、可选 PG 持久化） |
| `RiskChain` | `struct` | 风控检查链（逐条执行注册的 RiskRule） |
| `RiskContext` | `struct` | 风控上下文（market_type、amount、limits 等） |
| `RiskRule` | `trait` | 风控规则接口（name() + check()） |
| `MaxOrderAmount` | `struct` | 单笔订单金额上限规则 |
| `MaxSlippage` | `struct` | 限价单价格偏离度规则 |
| `RateLimit` | `struct` | 下单频率限制规则 |
| `MaxPosition` | `struct` | 标的持仓上限规则 |
| `MinTradeQty` | `struct` | 最小交易数量规则 |
| `TradingHours` | `struct` | 交易时段规则 |

### gRPC Server (`server`)

| 导出 | 类型 | 说明 |
|------|------|------|
| `TradingEngineService` | `struct` | gRPC server 实现，分发 5 个 RPC 到 OrderManager / BrokerRegistry |

### PostgreSQL 持久化 (`store`)

| 导出 | 类型 | 说明 |
|------|------|------|
| `OrderStore` | `struct` | 订单 CRUD（save / load / update / load_non_terminal_orders） |
| `IdempotencyStore` | `struct` | 幂等键检查与注册（check / register） |
| `run_migrations()` | `fn` | 运行 sqlx 迁移（创建 orders / idempotency_keys 表） |

### 错误类型

| 导出 | 说明 |
|------|------|
| `Error` | 统一错误枚举（BrokerNotRegistered/Broker/StateMachine/RiskRejection/Persistence/Grpc） |

## gRPC 服务

通过 `proto/trading-engine.proto` 定义，7 个 RPC 方法：

| RPC | 说明 |
|-----|------|
| `ExecuteOrder` | 执行下单 |
| `CancelOrder` | 撤单 |
| `GetOrder` | 查询订单状态 |
| `GetPositions` | 查询持仓 |
| `GetAccount` | 查询账户信息 |
| `GetFills` | 查询成交明细（OKX 专有） |
| `GetOrdersHistory` | 查询历史订单（OKX 专有） |

## 关联文档

- [broker-gateway-architecture.md](../../../openspec/specs/global/broker-gateway-architecture.md) — Broker Gateway 三层架构设计
- [trading-engine--core-types spec](../../../openspec/specs/trading-engine--core-types/spec.md) — 核心类型规范（归档后可用）
- [trading-engine--proto spec](../../../openspec/specs/trading-engine--proto/spec.md) — gRPC 服务规范（归档后可用）

## 模块状态

| 模块 | 状态 |
|------|------|
| `state` | ✅ 已实现 |
| `state.fills` | ✅ 已实现（FillInfo + OrderHistoryInfo 类型） |
| `market_type` | ✅ 已实现 |
| `broker` | ✅ 已实现（trait + 注册表 + PaperBroker + OkxBroker） |
| `broker.paper` | ✅ 已实现（PaperBroker 模拟交易所） |
| `broker.okx` | ✅ 已实现（OkxBroker — OKX REST API v5 实盘 Adapter） |
| `engine.order_state_machine` | ✅ 已实现 |
| `engine.OrderManager` | ✅ 已实现 |
| `engine.risk` | ✅ 已实现（RiskChain + 6 条内置规则） |
| `store` | ✅ 已实现（OrderStore + IdempotencyStore + sqlx 迁移） |
| `server` | ✅ 已实现（TradingEngineService + 7 RPC 分发） |
| `telemetry` | ✅ 已实现（Prometheus metrics + gRPC interceptor + tracing span） |
