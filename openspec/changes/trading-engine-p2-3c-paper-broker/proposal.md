## Why

PaperBroker 是 Broker Gateway 架构中定义的第一个 Adapter 实现，作为验证 trait 抽象正确性的「试金石」。目前 `BrokerGateway` trait 和 `BrokerRegistry` 框架骨架已完成（P2.3a），但缺少运行时实例——没有 PaperBroker，订单状态机（P2.3b）无法在无交易所 API 的环境下端到端验证，策略回测和模拟盘也无法启动。

## What Changes

- 新增 `src/trading-engine/core/src/broker/paper.rs` — PaperBroker 结构体，实现 `BrokerGateway` trait
  - 内存模拟持仓/账户/订单簿
  - 支持 Crypto（市价单即时成交）、A-Stock（T+1 限制）、Forex 三种市场类型
  - 工厂函数可供 `BrokerRegistry::register()` 注册
- 新增 `src/trading-engine/core/tests/paper_broker.rs` — 多市场集成测试
  - 正常下单/撤单/查单路径
  - A 股 T+1 次日才可卖出
  - 加密货币 StopMarket 触发
- 注册 PaperBroker 工厂到 `BrokerRegistry`（在 broker 模块初始化入口或 `main.rs` 中）

## Capabilities

### New Capabilities
- `trading-engine--broker--paper-broker`: PaperBroker 模拟交易所实现——内存撮合、多市场结算规则模拟、BrokerRegistry 工厂注册

### Modified Capabilities

（无 — BrokerGateway trait 和 Registry 接口不变）

## Impact

- 新增文件：`src/trading-engine/core/src/broker/paper.rs` + `tests/paper_broker.rs`
- 修改文件：`src/trading-engine/core/src/broker/mod.rs`（添加 `pub mod paper;`）
- 不涉及现有模块修改（状态机、OrderManager、registry 均不变）
