## Context

Broker Gateway 三层架构已在 `openspec/specs/global/broker-gateway-architecture.md` 中完整定义。P2.3a 完成了 `BrokerGateway` trait + `BrokerRegistry` 骨架，P2.3b 完成了 `OrderStateMachine` + `OrderManager`。当前状态：trait 已就绪，但无运行时 Adapter 实例——PaperBroker 是第一个实现，用于验证抽象正确性和支持模拟盘/回测。

`broker-gateway-architecture.md` §3.5 定义了 PaperBroker 为「通用内存撮合模拟交易所」，§11.2 定义了测试场景。

约束：
- 必须是纯内存实现，不依赖外部服务/数据库
- 必须支持三种市场类型（Crypto / AStock / Forex）的差异化结算规则
- 工厂签名必须与 `BrokerRegistry::register()` 兼容（`Fn(&serde_json::Value) -> Box<dyn BrokerGateway>`）

## Goals / Non-Goals

**Goals:**
- PaperBroker 完整实现 `BrokerGateway` trait 的 10 个方法
- 支持 Crypto 市价单即时撮合成交
- 支持 A-Stock T+1 卖出限制（当日买入不可卖出）
- 支持 Forex 隔夜利息记录
- 内置模拟账户（初始资金、持仓、订单簿）
- 工厂函数——`PaperBroker::new(config)` 可注册到 BrokerRegistry
- 集成测试覆盖三种市场的核心路径

**Non-Goals:**
- 不是完整撮合引擎（不实现限价单挂单队列、不实现 StopMarket 自动触发逻辑——仅通过 `capabilities()` 声明不支持复杂订单类型）
- 不包括资金费率模拟（属于永续合约特有逻辑，留待 Phase 3）
- 不涉及 PostgreSQL 持久化（P2.3e）
- 不涉及 gRPC 集成（P2.4）

## Decisions

| 决策 | 选项 | 选择 | 理由 |
|------|------|------|------|
| 市场结算规则实现方式 | 枚举 match vs trait 策略 | **枚举 match** | 仅 3 种市场类型，每种规则差异有限（主要是 T+1），match 比策略模式更直接；后续市场增多再提取 trait |
| 模拟撮合方式 | 价格交叉即时成交 vs 挂单队列 | **即时成交** | PaperBroker 面向模拟盘和状态机验证，不需要真实订单簿；限价单按传入价格直接成交 |
| 模拟账户实现 | 独立 struct vs 内联字段 | **独立 PaperAccount struct** | 账户逻辑（资金校验、持仓更新）独立于订单处理，拆分后 paper.rs 更清晰 |
| Broker 标识 | `PaperBroker` 硬编码 vs 配置化 | **硬编码 `"PaperBroker"`** | 模拟 Broker 始终只有一个实例，没有必要配置化；工厂函数中固定返回 |

### 数据结构

```rust
/// PaperBroker 模拟账户。
struct PaperAccount {
    equity: Decimal,
    cash: Decimal,
    positions: HashMap<String, Position>,
    created_at: i64,
}
```

PaperBroker 持有 `Mutex<PaperAccount>` 以支持 `&self` 方法签名（`BrokerGateway` 所有方法接受 `&self`）。

### 市场结算规则

```rust
fn check_trading_restrictions(&self, params: &CreateOrderParams, account: &PaperAccount) -> Result<()> {
    match self.config.market_type {
        MarketType::Crypto => Ok(()),                                    // 7×24，无限制
        MarketType::AStock => self.check_a_stock_restrictions(params, account),
        MarketType::Forex => Ok(()),                                     // 外汇保证金交易 24h
        MarketType::Futures => Ok(()),                                   // ponytail: 暂不实现限制
    }
}
```

A 股限制：对于 `OrderSide::Sell`，检查持仓 `buy_date` 是否为今日（T+0 禁止卖出）。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| A 股 T+1 仅检查日期维度 | 当前只识别「当日买入不可卖出」，不区分个股融券可用余额。初期模拟盘够用，后续可通过 `options` 字段扩展 |
| `Mutex` 单线程瓶颈 | PaperBroker 是单实例模拟盘，不存在并发热点。实盘 Broker 才是无锁设计 |
| PaperBroker 不实现限价单队列 | `capabilities()` 中标明不支持限价单，上层可通过能力声明感知。如果回测需要限价单模拟，P3 追加 |
