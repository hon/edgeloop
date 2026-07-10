## Why

P2.3c 完成了 Broker 框架和 PaperBroker，但 OrderManager 的下单流程缺少风控预检环节。当前风控占位（`engine/risk.rs` 28 行骨架）的 `RiskRule::check()` 参数为 `&()`，无法执行实际检查。在引入实盘 Broker（OkxBroker、CtpBroker）之前，风控检查链必须可用——每条下单请求在到达 Broker 前经过 6 条内置风控规则的逐条校验。

## What Changes

- **RiskRule trait** — 从 `check(&self, &())` 改为 `check(&self, &OrderStateMachine, &RiskContext)`，接收真实订单上下文
- **RiskContext 结构体** — 封装风控所需上下文（市场类型、标的、方向、金额、限价配置、上次下单时间）
- **RiskChain 实现** — `Vec<Box<dyn RiskRule>>`，`pre_check()` 方法逐条执行规则，全部通过返回 Ok，任一条拒绝返回 `Error::RiskRejection`
- **6 条内置风控规则** — MaxOrderAmount、MaxSlippage、RateLimit、MaxPosition、MinTradeQty、TradingHours
- **crate::Error 集成** — 新增 `RiskRejection { rule, reason }` 变体
- **OrderManager 集成** — 新增 `risk_chain: Option<Arc<RiskChain>>` 字段、`execute_order()` 方法（含风控预检步骤）
- **测试** — 每条规则 ≥3 测试用例 + RiskChain 集成测试 + OrderManager 全链路测试

## Capabilities

### New Capabilities
- `trading-engine--engine--risk-chain`: 风控检查链，包含 RiskRule trait、RiskChain 编排器、6 条内置规则、OrderManager 集成

### Modified Capabilities
- （无现有 spec 变更）

## Impact

- `src/trading-engine/core/src/engine/risk.rs` — 28 行 → 完整实现
- `src/trading-engine/core/src/engine/mod.rs` — OrderManager 新增字段和方法
- `src/trading-engine/core/src/lib.rs` — 导出 RiskRule/RiskChain/RiskContext
- `src/trading-engine/core/src/error.rs` — 新增 RiskRejection 变体
- `src/trading-engine/core/tests/risk_chain.rs` — 新增测试文件
- `src/trading-engine/core/README.md` — 更新模块状态表
