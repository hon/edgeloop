## Why

Phase 2.3a 已完成 Rust 项目基础设施、核心类型定义和 Broker Gateway trait 骨架。下一步是实现**订单状态机（Order State Machine）** 和 **OrderManager 核心编排逻辑**——这是交易引擎的心脏，负责订单在全生命周期的状态转换一致性保障。

P2.3b 是 Phase 2.3 的核心子阶段，目标是将状态机从"设计文档中的状态转换表"落地为"编译期保证的 Rust 代码 + 100% 测试覆盖"。

## What Changes

- **新建 `OrderStateMachine`**：纯状态机结构体，枚举驱动的 `OrderStatusTransition`，`transition()` 方法执行合法转换并拒绝非法转换
- **扩充 `OrderManager`**：从空骨架变为持有活跃订单状态机的管理器，提供 `submit_order()`、`on_fill()`、`on_partial_fill()`、`cancel_order()`、`on_reject()`、`on_expire()` 方法
- **新增状态转换测试文件**：`tests/order_state_machine.rs`，覆盖 broker-gateway-architecture.md §11.1 中定义的全部转换路径 + 非法转换路径
- **新增 `OrderManager` 单元测试**：覆盖正常下单、撤单、并发边界

## Capabilities

### New Capabilities

- `engine--order-state-machine`: 订单状态机的类型定义、合法/非法转换规则、状态持久化快照。
- `engine--order-manager`: OrderManager 核心编排逻辑——下单流程编排、幂等 client_order_id 生成、订单查找。

### Modified Capabilities

*无。不修改现有任何 capabilities 的 spec 级行为。*

## Impact

- **仅限** `src/trading-engine/core/` 目录
- 修改 `src/trading-engine/core/src/engine/mod.rs` — OrderManager 从骨架到完整实现
- 新建 `src/trading-engine/core/src/engine/order_state_machine.rs` — 状态机实现
- 新建 `src/trading-engine/core/tests/order_state_machine.rs` — 状态机测试（符合架构文档 §11.1 要求）
- 新建 `src/trading-engine/core/tests/order_manager.rs` — OrderManager 测试
- 依赖：P2.3a 已定义的 `OrderStatus`、`OrderStatusKind`、`CreateOrderParams`、`Error` 类型
- 不修改任何外部 crate 或 TS 代码
