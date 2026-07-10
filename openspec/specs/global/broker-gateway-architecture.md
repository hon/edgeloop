# Broker Gateway 架构

> 交易所/交易商对接的通用三层架构设计。定义如何通过统一的接口抽象，接入任意市场类型（数字货币、A 股、外汇等）的交易执行通道。
>
> 最后更新: 2026-07-10 | 版本: v2.1（代码示例补全修复）

---

## 1. 动机与目标

### 1.1 背景

edgeloop 的数据层已通过 `SyncSource` 接口 + Adapter 模式实现了多数据源的统一接入（OKX、TickFlow、pytdx、mootdx），证明了**适配器模式 + 工厂注册 + 配置驱动**在数据接入场景下的有效性。

交易执行（下单、撤单、持仓查询）面临类似的多样性——不同交易所/交易商的 API 协议、订单类型、结算规则各不相同。但交易执行比数据同步有更高的要求：

| 数据同步 (`SyncSource`) | 交易执行 (Broker) |
|------------------------|-------------------|
| 只读操作 | 读写操作，涉及资金安全 |
| 无状态，每次请求独立 | **有状态**——订单有生命周期 |
| 请求→响应，同步模式 | **异步**——下单立即返回，成交后回调 |
| 不需要幂等（重复可去重） | **必须幂等**——失败重试不能重复下单 |
| 错误恢复=重试+过滤 | **需要状态对账**——崩溃后向交易所查询未决状态 |

因此，不能直接复用 `SyncSource` 模式，需要在同一思想基础上构建一个**更厚的三层架构**。

### 1.2 目标

1. **统一抽象** — 一套 `BrokerGateway` 接口覆盖所有交易所/交易商的下单、撤单、查单、持仓、账户操作
2. **市场类型无关** — 同一架构同时支撑数字货币、A 股、外汇等不同市场的交易商对接
3. **安全隔离** — 资金操作走独立的 Rust 进程，与 Node 编排层进程隔离
4. **状态可恢复** — 进程崩溃后自动恢复未决订单，向交易所查询最新状态
5. **幂等保护** — 网络重试不导致重复下单
6. **配置驱动** — 新增交易商只需加配置，不改代码

### 1.3 与架构总览的关系

本文档是 `architecture-overview.md`（v12）中以下内容的延伸设计：

| 架构总览章节 | 本文档延伸 |
|-------------|-----------|
| §2 分层 — `trading-engine` Rust 独立进程 | 定义三层架构和每层的语言/进程边界 |
| §4.1 订单生命周期 | 将状态机落地到 Rust 类型系统 |
| §4.2 风控规则框架 | 定义 Broker 层风控的接口和调用链 |
| §4.3 状态恢复与容错 | 细化 Broker Gateway 的进程恢复流程 |
| §4.4 跨语言调用策略 | 确定 gRPC 为 TS ←→ Rust 通信协议 |
| §6 工具化接口 | 定义 `BrokerGateway` 作为交易工具接口 |
| §11 Phase 2.3/3 — trading-engine/broker-gateway | 调整为 Rust 优先实施 |

---

## 2. 三层架构

### 2.1 架构总览

```
┌──────────────────────────────────────────────────────────────┐
│  第三层：交易编排层 (services/live-trading/)                   │
│  职责：接收策略信号 → 下单决策 → 仓位管理 → 人机环确认        │
│  语言：TypeScript (Fastify 独立服务)                           │
│  调用：BrokerGateway 抽象（不感知具体交易所）                  │
│  市场差异：交易时段、结算规则、杠杆策略在 此层处理              │
├──────────────────────────────────────────────────────────────┤
│                          gRPC                                 │
│                     (protobuf 契约)                           │
├──────────────────────────────────────────────────────────────┤
│  第二层：订单状态机 + 核心交易引擎 (trading-engine/core)        │
│  职责：订单状态机、幂等保护、崩溃恢复、通用风控检查链           │
│  语言：Rust (独立进程，gRPC server)                            │
│  状态：订单持久化到 PostgreSQL                                 │
│  市场差异：核心状态机统一，差异在适配器层映射                   │
│                     → trait 调用（同进程）                     │
├──────────────────────┬───────────────────────┬───────────────┤
│  第一层：Broker Adapter                                      │
│  职责：交易所 API 协议翻译                                    │
│  语言：Rust (trading-engine/core 内嵌 crate)                   │
│                                                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐ │
│  │ OkxBroker│  │PaperBroker│  │IbkrBroker│  │ CtpBroker    │ │
│  │ (crypto) │  │ (模拟盘)  │  │(外汇/美股)│  │ (A 股)       │ │
│  │ REST     │  │ 内存撮合  │  │ ClientAPI│  │ FIX/CTP API  │ │
│  └──────────┘  └──────────┘  └──────────┘  └──────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

### 2.2 分层职责与语言

| 层 | 目录 | 语言 | 进程 | 职责 |
|----|------|------|------|------|
| 第三层 | `src/services/live-trading/` | TypeScript | 独立 Fastify | 策略信号→下单决策、仓位管理、人机环 |
| 第二层 | `src/trading-engine/core/` | **Rust** | 独立 gRPC | 订单状态机、幂等、风控、恢复 |
| 第一层 | `src/trading-engine/core/src/broker/` | **Rust** | 同一进程内嵌 | 交易所 API 协议翻译 |

> **说明**：`architecture-overview.md` §4 目录树中 `trading-engine/` 无 `core/` 子目录（当前仅占位）。本文档在实施时将引擎代码收敛在 `trading-engine/core/` 下（Rust 项目通常以 `core/` 作为 crate 根目录），`trading-engine/` 未来可容纳引擎周边工具（如部署脚本、性能测试）。

> **关键决策**：第二层和第一层同属一个 Rust 进程，通过 trait 接口而非 gRPC 调用。Adapter 被注册到 Engine 内部，无额外的进程间通信开销。

### 2.3 技术选型理由

`trading-engine/core` 直接用 Rust 而非先 TS 再重写，理由：

| 因素 | 评估 |
|------|------|
| **安全关键** | 订单和资金操作不允许运行时错误，Rust 的编译期保证 + 无 GC 延迟是本质优势 |
| **当前状态** | `trading-engine/` 目前仅 `.gitkeep`，尚未开始，零迁移成本 |
| **不需要 TS 原型** | 与 `sync-engine` 不同（I/O 密集），trading engine 是计算密集+状态密集，TS 原型→Rust 重写反而浪费 |
| **架构已预留** | architecture-overview.md §2 已将 trading-engine 标为 Rust，§4.3 已规划 broker-gateway 恢复矩阵 |

**例外**：`services/live-trading/` 保持 TypeScript，它与 `ai-orchestrator` 同属编排类服务，I/O 密集，Rust 无收益。

---

## 3. 第一层：Broker Adapter

### 3.1 接口定义

每个交易所/交易商实现以下 trait：

```rust
/// Broker Gateway 核心接口。
/// 每个 Adapter 通过 `exchange()` 返回的标识符即为 `BrokerRegistry` 的注册键。
#[async_trait]
pub trait BrokerGateway: Send + Sync {
    /// 交易所标识（如 "OKX"、"IBKR"、"CTP"），同时也是 `BrokerRegistry` 的注册键
    fn exchange(&self) -> &str;

    /// 市场类型
    fn market_type(&self) -> MarketType;

    /// 连接/认证
    async fn connect(&self, config: &ConnectConfig) -> Result<()>;

    /// 下单
    async fn create_order(&self, params: &CreateOrderParams) -> Result<OrderStatus>;

    /// 撤单
    async fn cancel_order(&self, order_id: &str) -> Result<()>;

    /// 查询订单状态
    async fn get_order(&self, order_id: &str) -> Result<OrderStatus>;

    /// 批量查询订单状态（崩溃恢复用）
    async fn get_orders(&self, order_ids: &[&str]) -> Result<Vec<OrderStatus>>;

    /// 查询持仓
    async fn get_positions(&self, symbols: &[&str]) -> Result<Vec<Position>>;

    /// 查询账户信息
    async fn get_account(&self) -> Result<AccountInfo>;

    /// 可选：订阅订单状态变更
    async fn on_order_update<F>(&self, callback: F) -> Result<()>
    where
        F: Fn(OrderStatusEvent) + Send + 'static;
}
```

### 3.2 标准化参数

```rust
/// 下单参数。市场特有字段走 options，不在接口层拍平所有差异。
pub struct CreateOrderParams {
    /// 标的 ID（如 "BTC-USDT-SWAP" / "600519" / "EUR/USD"）
    pub symbol: String,
    /// 买卖方向
    pub side: OrderSide,
    /// 订单类型
    pub order_type: OrderType,
    /// 数量
    pub quantity: Decimal,
    /// 价格（市价单传 None）
    pub price: Option<Decimal>,
    /// 客户端幂等键（由 OrderManager 生成，全局唯一）
    pub client_order_id: String,
    /// 市场特有参数（如杠杆、timeInForce、质押券等）
    pub options: HashMap<String, Value>,
}

pub enum OrderSide { Buy, Sell }

pub enum OrderType {
    Market,
    Limit,
    StopMarket,
    StopLimit,
    // 各 Adapter 通过 capabilities() 声明支持的子集
}
```

### 3.3 标准化订单状态

```rust
/// 所有市场的标准订单状态。各 Adapter 负责将交易所原始状态映射为此枚举。
pub enum OrderStatus {
    /// 风控预检中（尚未到达交易所）
    Pending,
    /// 已提交至交易所
    Submitted { exchange_order_id: String },
    /// 部分成交
    PartialFill { filled_qty: Decimal, remaining_qty: Decimal },
    /// 全部成交
    Filled { filled_qty: Decimal, avg_price: Decimal },
    /// 被交易所拒绝
    Rejected { reason: String, exchange_code: Option<String> },
    /// 已撤销
    Cancelled,
    /// 过期
    Expired,
}
```

### 3.4 Adapter 能力声明

不同交易所支持的订单类型和功能不同，Adapter 通过能力声明告知上层：

```rust
pub struct BrokerCapabilities {
    pub exchange: &'static str,
    pub market_type: MarketType,
    pub supported_order_types: &'static [OrderType],
    pub supports_cancel: bool,
    pub supports_batch_query: bool,
    pub supports_websocket_update: bool,
    pub max_leverage: u32,
    pub min_order_quantity: Decimal,
    pub requires_price_precision: u32,
    pub requires_quantity_precision: u32,
}
```

`services/live-trading` 在下单前通过 `capabilities()` 校验参数合法性，拒绝不兼容的请求。

### 3.5 内置 Adapter

| Adapter | 类型 | 通信方式 | 用途 |
|---------|------|---------|------|
| `PaperBroker` | 通用 | 内存撮合 | 模拟盘、回测验证、策略调试 |
| `OkxBroker` | Crypto | HTTP REST | 数字货币实盘（OKX 交易所） |
| `IbkrBroker` | 外汇/美股 | Client Portal API / FIX | 盈透证券 |
| `CtpBroker` | A 股 | CTP API (待定) | 中金所/上期所等国内期货 |

> **PaperBroker 是验证抽象正确性的试金石**：它必须正确模拟 A 股 T+1 结算、外汇隔夜利息、加密货币资金费率等差异——如果 PaperBroker 能做到，那这套抽象就是对的。

---

## 4. 第二层：订单状态机 + 核心交易引擎

### 4.1 目录结构

```
src/trading-engine/core/
├── Cargo.toml
├── src/
│   ├── main.rs                       # gRPC server 入口
│   ├── lib.rs                        # 公共类型导出
│   ├── state/
│   │   ├── mod.rs
│   │   ├── order.rs                  # 订单类型 + 状态机
│   │   ├── position.rs               # 持仓类型
│   │   └── account.rs                # 账户类型
│   ├── engine/
│   │   ├── mod.rs
│   │   ├── order_manager.rs          # 订单生命周期管理
│   │   ├── risk.rs                   # 风控检查链
│   │   └── recovery.rs               # 崩溃恢复逻辑
│   ├── broker/
│   │   ├── mod.rs                    # BrokerGateway trait
│   │   ├── paper.rs                  # PaperBroker ✅ Phase 2.3
│   │   ├── okx.rs                    # OkxBroker 📋 Phase 3
│   │   ├── ibkr.rs                   # IbkrBroker 📋 Phase 3+
│   │   └── registry.rs              # 工厂注册表 ✅ Phase 2.3
│   ├── pb/                           # protobuf 生成代码
│   │   └── trading.rs
│   ├── pg/                           # PostgreSQL 持久化
│   │   ├── mod.rs
│   │   ├── orders.rs
│   │   └── positions.rs
│   └── telemetry/
│       ├── mod.rs
│       └── tracing.rs               # OpenTelemetry 追踪
├── tests/
│   ├── order_state_machine.rs
│   ├── paper_broker.rs
│   └── recovery.rs
├── proto/
│   └── trading-engine.proto          # gRPC 服务定义
└── build.rs
```

### 4.2 订单状态机（实现 architecture-overview.md §4.1）

```rust
/// 订单状态判别枚举。将 `OrderStatus` 变体分为「非终态」和「终态」两组，
/// 用于状态转换的前置条件检查——终态订单不应触发任何新转换。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OrderStatusKind {
    Pending,
    Submitted,
    PartialFill,
    Filled,
    Rejected,
    Cancelled,
    Expired,
}

impl OrderStatus {
    pub fn kind(&self) -> OrderStatusKind {
        match self {
            OrderStatus::Pending => OrderStatusKind::Pending,
            OrderStatus::Submitted { .. } => OrderStatusKind::Submitted,
            OrderStatus::PartialFill { .. } => OrderStatusKind::PartialFill,
            OrderStatus::Filled { .. } => OrderStatusKind::Filled,
            OrderStatus::Rejected { .. } => OrderStatusKind::Rejected,
            OrderStatus::Cancelled => OrderStatusKind::Cancelled,
            OrderStatus::Expired => OrderStatusKind::Expired,
        }
    }
}

/// 订单状态机。每个订单在内存中持有此实例，状态变更通过方法调用触发。
///
/// `OrderStatusKind` 是 `OrderStatus` 的变体判别枚举，由辅助方法 `OrderStatus::kind()` 返回，
/// 用于状态转换的前置条件检查（非终态/终态分组），而非直接 match 枚举变体。
pub struct OrderStateMachine {
    pub order_id: String,
    pub client_order_id: String,
    pub status: OrderStatus,
    pub version: u32,                // 单调递增，用于事件去重
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub exchange_order_id: Option<String>,
    pub quantity: Decimal,           // 下单数量，状态转换时计算剩余量
    pub filled_qty: Decimal,
    pub avg_price: Option<Decimal>,
    pub error: Option<String>,
}
```

状态转换规则直接对应 `architecture-overview.md` §4.1 的状态转换表：

```rust
impl OrderStateMachine {
    /// 风控通过，提交至交易所
    pub fn submit(&mut self, exchange_order_id: String) -> Result<()> {
        self.assert_state(&[OrderStatusKind::Pending])?;
        self.status = OrderStatus::Submitted { exchange_order_id };
        self.version += 1;
        Ok(())
    }

    /// 收到成交回报
    pub fn fill(&mut self, qty: Decimal, price: Decimal) -> Result<()> {
        self.assert_state(&[OrderStatusKind::Submitted, OrderStatusKind::PartialFill])?;
        self.filled_qty += qty;
        self.avg_price = Some(/* weighted average */);
        self.status = if self.filled_qty >= self.quantity {
            OrderStatus::Filled { filled_qty: self.filled_qty, avg_price: self.avg_price.unwrap_or(price) }
        } else {
            OrderStatus::PartialFill { filled_qty: self.filled_qty, remaining_qty: self.quantity - self.filled_qty }
        };
        self.version += 1;
        Ok(())
    }

    /// 订单被拒绝
    pub fn reject(&mut self, reason: String, code: Option<String>) -> Result<()> {
        self.assert_state(&[OrderStatusKind::Pending, OrderStatusKind::Submitted])?;
        self.error = Some(reason.clone());
        self.status = OrderStatus::Rejected { reason, exchange_code: code };
        self.version += 1;
        Ok(())
    }

    fn assert_state(&self, allowed: &[OrderStatusKind]) -> Result<()> {
        if allowed.contains(&self.status.kind()) {
            Ok(())
        } else {
            Err(StateError::InvalidTransition { ... })
        }
    }
}
```

### 4.3 OrderManager（核心编排）

```rust
pub struct OrderManager {
    broker_registry: Arc<BrokerRegistry>,
    state_machines: RwLock<HashMap<String, OrderStateMachine>>,
    pg: Arc<PgPool>,
    risk_chain: Arc<RiskChain>,
    idempotency_store: Arc<IdempotencyStore>,
}

impl OrderManager {
    /// 执行下单——完整链路：风控 → 幂等 → 状态机 → Broker Adapter → 持久化
    pub async fn execute_order(&self, exchange: &str, params: CreateOrderParams) -> Result<OrderStateMachine> {
        // 1. 幂等检查
        if let Some(existing) = self.idempotency_store.get(&params.client_order_id) {
            return Ok(existing);
        }

        // 2. 获取 Broker Adapter
        let broker = self.broker_registry.get(exchange)?;

        // 3. 能力校验
        let caps = broker.capabilities();
        if !caps.supported_order_types.contains(&params.order_type) {
            return Err(UnsupportedOrderType);
        }

        // 4. 创建状态机实例
        let mut order = OrderStateMachine::new(params);

        // 5. 风控预检链（同步，阻塞式）— 任何规则未通过则直接返回 Err，不继续
        self.risk_chain.pre_check(&order).await?;
        // 预检通过后不需要额外的状态转换——订单仍为 Pending，等待 Broker 确认

        // 6. 发送至 Broker
        let result = broker.create_order(&order.to_create_params()).await?;
        order.submit(result.exchange_order_id)?;

        // 7. 持久化 + 记录幂等
        self.pg.save_order(&order).await?;
        self.idempotency_store.set(order.client_order_id.clone(), order.clone());

        Ok(order)
    }
}
```

### 4.4 风控检查链（实现 architecture-overview.md §4.2）

```rust
#[async_trait]
pub trait RiskRule: Send + Sync {
    fn name(&self) -> &str;
    async fn check(&self, order: &OrderStateMachine, ctx: &RiskContext) -> Result<()>;
}

pub struct RiskChain {
    rules: Vec<Box<dyn RiskRule>>,
}

impl RiskChain {
    /// 逐条执行风控检查，全部通过才返回 Ok
    pub async fn pre_check(&self, order: &OrderStateMachine) -> Result<()> {
        let ctx = self.build_context(order).await;
        for rule in &self.rules {
            rule.check(order, &ctx).await
                .map_err(|e| RiskRejection { rule: rule.name(), reason: e.to_string() })?;
        }
        Ok(())
    }
}
```

内置风控规则（与 architecture-overview.md §4.2 表对应）：

| 规则 | Rust 模块 | 配置源 |
|------|----------|--------|
| 单笔金额限制 | `rules::max_order_amount` | `config/markets.json` |
| 价格偏离检查 | `rules::max_slippage` | `config/markets.json` |
| 下单频率限制 | `rules::rate_limit` | `config/markets.json` |
| 持仓上限 | `rules::max_position` | `config/markets.json` |
| 最小交易量 | `rules::min_trade_qty` | Broker Adapter `capabilities()` |
| 交易时段 | `rules::trading_hours` | `config/markets.json` market type |

### 4.5 崩溃恢复（实现 architecture-overview.md §4.3）

```rust
impl OrderManager {
    /// 进程启动时调用：从数据库加载非终态订单，向交易所查询当前状态
    pub async fn recover(&self) -> Result<RecoveryReport> {
        // 1. 加载所有非终态订单
        let pending = self.pg.load_non_final_orders().await?;

        let mut report = RecoveryReport::default();

        // 2. 按交易所分组，批量查询
        for (exchange, orders) in group_by_exchange(&pending) {
            let broker = self.broker_registry.get(exchange)?;
            let order_ids: Vec<&str> = orders.iter().map(|o| o.exchange_order_id.as_str()).collect();

            // 3. 向交易所查询最新状态
            let remote_statuses = broker.get_orders(&order_ids).await?;

            // 4. 状态同步
            // ponytail: 简化假设 get_orders 返回顺序与请求一致（大多数 REST API 如此）。
            // 如果某交易所 API 返回乱序，改为按 exchange_order_id 构建 HashMap 匹配。
            for (order, remote) in orders.iter().zip(remote_statuses.iter()) {
                self.state_machines.sync(&order.order_id, remote)?;
                self.pg.update_order(&order).await?;
                report.synced += 1;
            }
        }

        Ok(report)
    }
}
```

### 4.6 gRPC 服务定义

```
// proto/trading-engine.proto
service TradingEngine {
    rpc ExecuteOrder(ExecuteOrderRequest) returns (OrderReply);
    rpc CancelOrder(CancelOrderRequest) returns (CancelReply);
    rpc GetOrder(GetOrderRequest) returns (OrderReply);
    rpc GetPositions(GetPositionsRequest) returns (PositionsReply);
    rpc GetAccount(GetAccountRequest) returns (AccountReply);
}
```

> 对应 `architecture-overview.md` §6.5 工具化接口表中的 `trading-engine` 工具集。

---

## 5. 第三层：交易编排层（TypeScript）

### 5.1 职责范围

`services/live-trading/` 是 TypeScript Fastify 服务，职责为：

1. **接收策略信号** — 从 `ai-orchestrator` 或 `strategy-signal/agent-engine` 接收 `TradingSignal`
2. **市场特定业务规则** — 处理不同市场的差异化逻辑（A股交易时段、外汇隔夜利息、加密货币杠杆策略）
3. **人机环确认** — 大额交易或风控敏感操作推送确认请求
4. **仓位管理** — 跟踪整合后的仓位视图（跨交易所、跨策略聚合）
5. **调用 `trading-engine/core`** — 通过 gRPC 代理请求

### 5.2 接口示例

```typescript
// services/live-trading/src/service.ts
export class LiveTradingService {
  constructor(
    private engineClient: TradingEngineClient,  // → gRPC → Rust trading-engine/core
    private riskOverrides: RiskOverrides,        // 市场特有的风控叠加
  ) {}

  /** 策略信号 → 下单执行 */
  async execute(signal: TradingSignal, market: MarketType): Promise<OrderResult> {
    // 1. 市场特有校验
    if (market === 'a-stock' && !this.isTradingHours('SH')) {
      throw new Error('A 股非交易时段')
    }

    // 2. 资金/仓位前置校验（跨交易所聚合逻辑）
    await this.checkPortfolioLimit(market, signal)

    // 3. 人机环确认（大额交易）
    // CONFIRMATION_THRESHOLD 定义在 config/live-trading.json 中，按市场类型配置
    if (signal.estimatedValue > CONFIRMATION_THRESHOLD) {
      await this.pushConfirmation(signal)
    }

    // 4. 通过 gRPC 委托 Rust 引擎执行
    return this.engineClient.executeOrder({
      exchange: signal.exchange,
      symbol: signal.symbol,
      side: signal.side,
      orderType: signal.orderType,
      quantity: signal.quantity,
      price: signal.price,
      clientOrderId: generateIdempotentKey(), // UUID v7，在 shared/utils 中定义
    })
  }
}
```

### 5.3 gRPC 客户端

```typescript
// services/live-trading/src/engine-client.ts
import * as grpc from '@grpc/grpc-js'
import { TradingEngineClient as ProtoClient } from './generated/trading-engine' // buf generate

export class TradingEngineClient {
  private client: ProtoClient

  constructor(address: string = process.env.TRADING_ENGINE_GRPC || 'localhost:50051') {
    this.client = new ProtoClient(address, grpc.credentials.createInsecure())
  }

  async executeOrder(params: ExecuteOrderParams): Promise<OrderReply> {
    return promisify(this.client.executeOrder.bind(this.client))({
      exchange: params.exchange,
      symbol: params.symbol,
      side: params.side,
      orderType: params.orderType,
      quantity: params.quantity.toString(),
      price: params.price?.toString(),
      clientOrderId: params.clientOrderId,
    })
  }
}
```

---

## 6. 承接 SyncSource 的设计模式

Broker Gateway 复用（而非照搬）数据层 `SyncSource` 已验证的设计模式：

| 模式 | `SyncSource`（数据层） | `BrokerGateway`（交易层） | 相同点 |
|------|----------------------|-------------------------|--------|
| **接口抽象** | `interface SyncSource` | `trait BrokerGateway` | ✅ 契约定义 |
| **每源一类** | `OkxAdapter`, `PytdxAdapter` | `OkxBroker`, `PaperBroker`, `IbkrBroker` | ✅ 独立实现 |
| **工厂注册** | `SyncManager.registerSource()` | `BrokerRegistry::register()` | ✅ 运行时注册 |
| **配置驱动** | `config/markets.json` exchanges段 | `config/markets.json` brokers段 | ✅ JSON 配置 |
| **可选能力** | `fetchKlinesBatch?()` feature detection | `capabilities()` 能力声明 | ✅ 运行时能力发现 |

### 6.1 配置驱动

沿用已有的 `config/markets.json`，扩展 brokers 配置段（**规划中**，当前 `config/markets.json` 尚未包含 `brokers` 段，将在实施 Phase 2.3 时添加）：

```jsonc
{
  "markets": {
    "crypto": {
      "displayName": "数字货币",
      "enabled": true,
      "sources": [
        { "name": "okx", "type": "crypto" }
      ],
      "brokers": [
        { "name": "paper", "type": "crypto", "enabled": true },
        { "name": "okx", "type": "crypto", "enabled": true,
          "symbols": ["BTC-USDT-SWAP", "ETH-USDT-SWAP"],
          "risk": { "maxOrderAmount": "10000", "maxLeverage": 10 }
        }
      ],
      "services": {
        "live-trading": { "enabled": true },
        "scanner": { "enabled": true }
      }
    },
    "a-shares": {
      "displayName": "A股",
      "enabled": true,
      "brokers": [
        { "name": "paper", "type": "a-stock", "enabled": true },
        { "name": "ctp", "type": "a-stock", "enabled": false }
      ],
      "services": {
        "live-trading": { "enabled": false }
      }
    },
    "forex": {
      "displayName": "外汇",
      "enabled": false,
      "brokers": [
        { "name": "ibkr", "type": "forex", "enabled": false }
      ],
      "services": {
        "live-trading": { "enabled": false }
      }
    }
  }
}
```

> **原则**：新增交易商 = 加一段 JSON 配置 + 一行注册代码，不改编排逻辑。

### 6.2 工厂注册

```rust
// trading-engine/core/src/broker/registry.rs
pub struct BrokerRegistry {
    factories: HashMap<String, Box<dyn Fn(&BrokerConfig) -> Box<dyn BrokerGateway>>>,
    instances: HashMap<String, Arc<dyn BrokerGateway>>,  // 已初始化的 Adapter 实例
}

impl BrokerRegistry {
    pub fn register<F>(&mut self, name: &str, factory: F)
    where F: Fn(&BrokerConfig) -> Box<dyn BrokerGateway> + 'static {
        self.factories.insert(name.to_string(), Box::new(factory));
    }

    pub fn get(&self, name: &str) -> Result<Arc<dyn BrokerGateway>> {
        self.instances.get(name)
            .cloned()
            .ok_or_else(|| BrokerError::NotRegistered(name.to_string()))
    }

    /// 根据配置初始化所有已注册的 Adapter。
    /// 工厂闭包为同步构造（创建 Broker 结构体），`connect()` 在此异步调用。
    pub async fn initialize_all(&mut self, config: &MarketConfig) -> Result<()> {
        for (name, broker_cfg) in &config.brokers {
            if !broker_cfg.enabled { continue; }
            let factory = self.factories.get(name)
                .ok_or_else(|| BrokerError::NoFactory(name.clone()))?;
            let broker = factory(broker_cfg);          // 同步构造
            broker.connect(&broker_cfg.connect_config()).await?; // 异步连接
            self.instances.insert(name.clone(), Arc::from(broker));
        }
        Ok(())
    }
}
```

---

## 7. 市场类型差异的处理

### 7.1 差异隔离原则

| 差异 | 在哪里处理 | 为什么在这里 |
|------|-----------|------------|
| API 协议不同（REST vs FIX vs WebSocket） | **第一层 — Adapter** | 协议翻译是 Adapter 的唯一职责 |
| 订单类型支持不同 | **第一层 — `capabilities()`** | 能力声明告知上层可用操作 |
| 状态码/错误码不同 | **第一层 — Adapter 映射** | 各交易所原始状态 → 标准枚举 |
| 结算规则（T+0/T+1/T+2） | **第三层 — 编排层** | 涉及资金管理，非 Adapter 职责 |
| 交易时段 | **第三层 — 编排层** | 取决于市场日历 |
| 杠杆/保证金规则 | **第三层 + 第二层风控** | 风控检查链通用，参数配置驱动 |
| 仓位核算方式 | **第三层 — 编排层** | 跨交易所聚合，非单交易所关心 |

### 7.2 `MarketType` 枚举

```rust
pub enum MarketType {
    Crypto,   // 7×24 交易，永续/交割合约
    AStock,   // 有休市有午休，T+1，融券受限
    Forex,    // 24h 分时段，保证金交易，隔夜利息
    Futures,  // 期货（国内/国际），交割日制度
}
```

`MarketType` 是配置驱动路由的依据——`services/live-trading` 据此加载不同的业务规则模块，不硬编码在 Rust 引擎中。

> **注意**：`MarketType` 需在 `trading-engine.proto` 中定义（而非仅在 Rust 侧硬编码），通过 gRPC 消息携带，使 TypeScript 编排层也能感知市场类型以做路由。

---

## 8. 跨语言调用规范（遵循 architecture-overview.md §4.4）

### 8.1 通信协议

| 通信对 | 协议 | 延迟 | 说明 |
|--------|------|------|------|
| `services/live-trading` → `trading-engine/core` | **gRPC** | 毫秒级 | 跨进程调用，protobuf 契约 |
| `trading-engine/core` → 交易所 API | HTTP / WebSocket / FIX | 网络延迟 | Broker Adapter 内部 |
| `ai-orchestrator` → `services/live-trading` | **HTTP (JSON)** | 毫秒级 | 与现有架构一致 |

### 8.2 gRPC 管理规范

复用 `architecture-overview.md` §4.4.4 的规则：

- 连接池（每个目标进程 2-4 个 gRPC 长连接）
- `deadline` 超时（下单默认 10s，查询可放宽）
- 指数退避重试（复用 `market-data` 的 `withRetry` 模式）
- 所有跨语言调用返回统一错误码（`3xxxx` trading-engine 范围）

### 8.3 Rust 进程健康管理

```jsonc
// ecosystem.config.js — PM2 管理 Rust 独立进程
{
  "apps": [
    {
      "name": "trading-engine",
      "script": "./target/release/trading-engine",
      // PM2 自动识别二进制文件，无需 exec_interpreter
      "restart_delay": 3000,
      "max_restarts": 10,
      "env": {
        "GRPC_PORT": "50051",
        "DATABASE_URL": "postgres://ta:ta_dev@localhost:5432/edgeloop",
        "MARKET_CONFIG_PATH": "./config/markets.json",
        "RUST_LOG": "info"
      }
    }
  ]
}
```

> PM2 覆盖 Phase 2 的进程看护需求。Phase 3 生产环境由 K8s sidecar 模式接管（`liveness probe` + `readiness probe`）。

### 8.4 错误码

遵循 `architecture-overview.md` 附录 A 的定义：

| 错误码 | 场景 | 含义 |
|--------|------|------|
| `30001` | 风控拒绝 | 预交易检查链任一规则未通过 |
| `30002` | 订单被拒 | Broker 拒绝订单（余额不足、市场关闭等） |
| `30003` | Broker 不可用 | 交易所 API 不可达或认证失败 |
| `30004` | 状态冲突 | 状态机收到非法状态转换请求 |
| `30005` | 幂等冲突 | `client_order_id` 已存在且参数不匹配 |

---

## 9. 与现有架构的集成

### 9.1 新增文件清单

```
开新目录：
  src/trading-engine/core/
    ├── Cargo.toml
    ├── proto/trading-engine.proto
    ├── build.rs
    └── src/**/*.rs

  src/services/live-trading/          (TypeScript, 新建目录占位→逐步实现)
    ├── server/
    │   ├── index.ts
    │   ├── live-trading-routes.ts
    │   ├── engine-client.ts
    │   └── types.ts
    ├── package.json
    └── tsconfig.json

修改：
  ecosystem.config.js                新增 trading-engine Rust 进程
  Cargo.toml                         新建 workspace（可选）
  config/markets.json                扩展 brokers 配置段
  shared/proto/                      新增 trading-engine.proto 引用
```

### 9.2 不修改的文件

| 目录 | 理由 |
|------|------|
| `src/strategy-signal/` | 保持 TS，计算热点后续按需 Rust 化 |
| `src/services/scanner/` | I/O 密集，TS 够用 |
| `src/ai-orchestrator/` | 编排层，保持 TS |
| `src/data-storage/` | 数据层，保持 TS |
| `src/market-interface/` | 行情数据，TS + ws-subscription 后续 Rust |

### 9.3 迁移路线调整

基于 v12 架构的 Phase 计划，调整如下：

| Phase | 原计划 (v12) | 调整后 |
|-------|-------------|--------|
| **Phase 2.3** | `trading-engine` TS 骨架 + Paper Broker TS | **trading-engine/core Rust**（含 PaperBroker） |
| Phase 2.4 | 端到端集成（TS 链路） | 端到端集成（TS + Rust gRPC 链路） |
| Phase 2.5 | 热点识别 | 不变 |
| Phase 3 🥉 | `broker-gateway` Rust（从 TS 重写） | **已提前完成，Phase 3 聚焦**`ws-subscription` + `risk-core` 优化 |

**调整理由**：`trading-engine/` 当前零代码，无 TS→Rust 重写成本。Rust 在状态机安全性和风控可靠性上的本质优势，远大于"先 TS 跑通再重写"的递进价值。

> **文档联动**：此调整与 `architecture-overview.md` v12 的 Phase 2.3 计划（TS 骨架 + Paper Broker TS）不同。`architecture-overview.md` 将在 v13 中更新 Phase 2.3/3 计划以反映 Rust 优先方案。

---

## 10. 开放问题

| 问题 | 状态 | 需要决策 |
|------|------|---------|
| Rust 中 Decimal 精度库选型（`rust_decimal` vs `bigdecimal`） | 待定 | 涉及资金字段精度标准 |
| gRPC TLS 是否在 Phase 2 启用 | 建议否（内网通信） | 如需要可配置 |
| `trading-engine/core` 是否与 `ws-subscription` 同 Rust workspace？ | 建议是 | 共享 proto 类型 + 工具库 |
| CTP/FIX 接入方式 | 待定 | 需要评估国内 CTP SDK 绑定方案 |
| PaperBroker 的撮合引擎复杂度 | 待定 | 初期简单价格成交，后续逐步完善 |

---

## 11. 测试策略

> Broker Gateway 涉及资金安全和状态机正确性，测试覆盖是硬性要求。本章定义测试分层与覆盖标准。

### 11.1 状态机测试（Rust 单元测试）

所有状态转换路径必须有测试覆盖，与 `architecture-overview.md` §4.1 的状态转换表一一对应：

| 测试文件 | 覆盖路径 | 核心断言 |
|---------|---------|---------|
| `tests/order_state_machine.rs` | `Pending → Submitted → Filled` | 正常下单全链路 |
| | `Pending → Rejected` | 风控拒绝路径 |
| | `Submitted → PartialFill → Filled` | 部分成交 |
| | `Submitted → Cancelled` | 主动撤单 |
| | `Submitted → Expired` | 订单过期 |
| | `PartialFill → Cancelled` | 部分成交后撤单 |
| | **非法转换**（如 `Filled → fill()`） | 预期返回 `StateError::InvalidTransition` |

> 状态机测试框架用标准 `#[test]` + `assert!(matches!(...))`，不引入额外测试框架。每个测试用例一行 setup + 一行断言，保持简洁。

### 11.2 PaperBroker 集成测试（Rust）

PaperBroker 是验证抽象正确性的试金石，其集成测试覆盖三种市场的差异化结算规则：

| 测试场景 | 验证点 |
|---------|--------|
| A 股 T+1 | 当日买入不可当日卖出 |
| 外汇隔夜利息 | 持仓过夜产生利息记录 |
| 加密货币资金费率 | 永续合约每 8 小时结算资金费率 |
| StopMarket 触发 | 价格触及止损价后自动转为市价单成交 |

测试文件：`tests/paper_broker.rs`。PaperBroker 使用内存撮合，测试无需外部依赖，可在 CI 中直接运行。

### 11.3 gRPC 契约测试（TS ↔ Rust）

确保 protobuf 类型在 TS 和 Rust 两侧一致：

| 测试点 | 方法 |
|--------|------|
| 请求序列化 | TS `executeOrder()` → Rust protobuf 反序列化不出错 |
| 响应反序列化 | Rust `OrderReply` → TS 解析正确 |
| 错误码映射 | Rust 返回 `30001-30005` → TS 侧正确解析为结构化错误 |
| 向后兼容 | `buf breaking` 检测 proto 变更 |

契约测试在 `services/live-trading/` 侧用 [vitest](https://vitest.dev) 编写，通过 `buf generate` 生成的 TS 类型与 Rust 侧的 gRPC mock server 交互。

### 11.4 风控规则测试

与 `architecture-overview.md` §9 要求一致，每条风控规则必须有对应测试：

```rust
// 示例：单笔金额限制规则测试
#[test]
fn test_max_order_amount_rejects_over_limit() {
    let rule = MaxOrderAmount::new(config_with_limit(10_000));
    let order = mock_order_with_amount(50_000);
    assert!(rule.check(&order, &mock_context()).is_err());
}
```

每条规则覆盖：正常通过、边界值（等于阈值）、超阈值拒绝、空持仓等边界场景。

### 11.5 崩溃恢复测试（Rust）

验证 `OrderManager::recover()` 的正确性：

| 测试场景 | 方法 |
|---------|------|
| 无待恢复订单 | `recover()` 返回 `synced: 0` |
| 有待恢复订单 + Broker 可达 | 从 PG 加载 → 调用 `get_orders` → 状态同步 |
| Broker 不可达 | `recover()` 返回 `Err`，进程继续启动但跳过恢复；后台定时重试直到 Broker 恢复 |
| 订单状态冲突 | 交易所返回已成交但本地为 Pending → 以交易所为准 |

测试文件：`tests/recovery.rs`。

### 11.6 全链路集成测试（端到端）

Phase 2.4 实施，验证完整链路（`architecture-overview.md` §9 要求）：

```
策略信号 → LiveTradingService → gRPC → OrderManager → PaperBroker → 状态回调
```

关键验证点：
- TS 侧 `execute()` → Rust 侧 `execute_order()` 全链路通
- gRPC 超时/重试行为
- trace_id 跨 TS ↔ Rust 进程传递

### 11.7 测试覆盖率标准

| 模块 | 行覆盖率阈值 | 说明 |
|------|-----------|------|
| 订单状态机 | **100%** | 所有状态转换路径 + 非法转换 |
| PaperBroker | 90%+ | 多市场结算规则覆盖 |
| 风控规则 | 100% | 每条规则至少 3 个测试用例 |
| OrderManager | 80%+ | 核心编排逻辑 |
| gRPC 契约 | — | 按 proto rpc 方法数，每方法 ≥1 条 |

> 覆盖率通过在 `Cargo.toml` 配置 `[coverage]` + `cargo llvm-cov` 生成报告。

---

## 附录 A：与 SyncSource 设计对照

| 对照项 | `SyncSource`（数据层，已实现） | `BrokerGateway`（交易层，本文档） |
|--------|-----------------------------|--------------------------------|
| 接口 | `interface SyncSource` | `trait BrokerGateway` |
| 标准化行 | `RawKlineRow` / `ARawRow` / `CryptoRawRow` | `OrderStatus` / `Position` / `AccountInfo` |
| 工厂注册 | `SyncManager.registerSource()` | `BrokerRegistry::register()` |
| 编排器 | `SyncManager`（批量线性同步） | `OrderManager`（单笔状态机驱动） |
| 可选能力 | `hasFetchKlinesBatch()` | `capabilities()` |
| 配置 | `config/exchanges.json` | `config/markets.json → brokers` |
| 语言 | TypeScript | Rust（core）+ TypeScript（编排） |
| 通信 | 同进程调用 | gRPC 跨进程 |

---

## 附录 B：相关文档

- `architecture-overview.md` §2 — 系统分层（trading-engine Rust 定位）
- `architecture-overview.md` §4.1 — 订单生命周期（状态机基础）
- `architecture-overview.md` §4.2 — 风控规则框架（风控检查链设计）
- `architecture-overview.md` §4.3 — 状态恢复与容错（进程恢复矩阵）
- `architecture-overview.md` §4.4 — 跨语言调用策略（napi-rs vs gRPC 选型）
- `architecture-overview.md` §6.5 — 工具化接口表（trading-engine 工具集）
- `architecture-overview.md` §11 — 迁移路线（Phase 2.3 / Phase 3 计划）
- `multi-market-service-architecture.md`（已废弃）— 服务层设计历史参考
