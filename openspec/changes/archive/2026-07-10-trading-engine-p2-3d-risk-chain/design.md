## Context

当前 `engine/risk.rs` 是 P2.3b 遗留的 28 行占位骨架：
- `RiskRule::check()` 参数为 `&()`，无法访问订单上下文
- `RiskChain` 是单元结构体，无规则列表，无 `pre_check()` 方法
- `OrderManager` 无风控字段，`submit_order()` 直接创建状态机，跳过风控

broker-gateway-architecture.md §4.4 已定义风控检查链的架构设计。本变更将其落地为可运行代码。

## Goals / Non-Goals

**Goals:**
- `RiskRule` trait 接受 `&OrderStateMachine` + `&RiskContext` 作为检查参数
- `RiskChain` 持有规则列表，`pre_check()` 逐条执行，全部通过返回 Ok
- 6 条内置规则覆盖下单前的核心风控场景
- `OrderManager` 集成风控——`execute_order()` 在创建状态机后、提交 Broker 前执行风控
- `crate::Error` 新增 `RiskRejection` 变体，携带规则名和拒绝原因
- 测试覆盖：每条规则 ≥3 用例 + 集成测试 + 全链路测试

**Non-Goals:**
- 不实现风控规则的动态加载/热更新（Phase 2.3e 或 2.4）
- 不实现风控参数的持久化存储（当前硬编码在测试中，生产通过 config/markets.json 加载）
- 不实现回测风控回放（architecture-overview.md §4.2 远期规划）
- 不实现人机环确认（属于第三层编排层职责）

## Decisions

### 1. RiskContext 作为独立上下文结构体

- **决策**：风控所需上下文（市场类型、金额、时间戳等）通过 `RiskContext` 结构体传递，而非直接从 `OrderStateMachine` 推导
- **理由**：
  - 部分字段（如 `last_order_time`）不在 `OrderStateMachine` 中——状态机只关心当前订单，而频率限制需要跨订单信息
  - `limits` 配置来自 Broker 的 `capabilities()` + 市场配置，非订单状态的一部分
  - 职责分离：`RiskContext` 由 `RiskChain::build_context()` 构建，规则实现只负责 `check()`
- **替代方案考虑**：将风险参数放在 `OrderStateMachine` 中 → 被拒绝，因为状态机会被事件溯源/持久化，而风控上下文是瞬态的

### 2. 规则按独立结构体组织，而非函数表

- **决策**：每条规则是一个实现 `RiskRule` trait 的结构体，放在 `engine/risk/rules/` 模块下
- **理由**：
  - 每条规则有自己的构造参数（如 `MaxOrderAmount::new(limit)`），配置驱动
  - 易于独立测试——每个结构体是独立的测试目标
  - 未来可扩展：热加载时通过 `new()` 替换规则实例
- **替代方案考虑**：函数表 `HashMap<&str, fn()>` → 被拒绝，无法携带规则参数（如限额），不符合 Rust 类型安全风格

### 3. OrderManager 集成以可选方式

- **决策**：`OrderManager.risk_chain` 为 `Option<Arc<RiskChain>>`，`execute_order()` 在 `Some` 时执行预检
- **理由**：
  - 向后兼容——现有 `submit_order()` 调用不受影响
  - 测试友好——测试可直接构造无风控的 OrderManager
  - 「先创建状态机再执行风控」的顺序：风控拒绝时状态机处于 Pending，可保留用于审计日志

### 4. MarketType 交易时段简化

- **决策**：A 股交易时段按固定窗口判断（9:30-11:30/13:00-15:00 周一到周五），不考虑节假日
- **理由**：节假日判断需要接入交易日历 API（或本地日历数据），超出本 Phase 范围
- **ponytail**: `AStock` 仅检查时间窗口，节假日判断在 P2.3e 或 Phase 2.4 通过 `trading_hours_override` 配置补充

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| `RiskContext` 在跨订单规则（如 RateLimit）中存在并发安全 | `last_order_time` 用 `AtomicI64` 或 `Mutex`；RateLimit 规则检查时 `&self` 通过内部 Mutex 访问 |
| 节假日判断省略导致 A 股非交易日能下单 | 当前仅 PaperBroker，无资金风险。实盘 Broker 前需补充日历配置或外部 API |
| 规则内 Mutex 死锁 | `check()` 中不嵌套锁；每个规则内部最多一个 Mutex lock |
