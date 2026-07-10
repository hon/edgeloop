## Context

P2.3a 已完成 `trading-engine/core` 的基础设施建设，定义了 `OrderStatus`/`OrderStatusKind`/`CreateOrderParams` 等核心类型。当前 `engine/` 模块仅为空骨架（`pub struct OrderManager;`），没有任何业务逻辑。

需要实现两个核心构件：
1. **OrderStateMachine** — 纯状态机，不依赖 IO，编译期保证状态转换合法性
2. **OrderManager** — 持有多个订单的状态机实例，编排下单/撤单/成交回调等流程

## Goals / Non-Goals

**Goals:**
- 实现 `OrderStateMachine` 结构体，包含所有合法状态转换路径
- 非法转换返回 `crate::Error::StateError::InvalidTransition`
- 实现 `OrderManager`，支持创建订单、撤单、成交回调、拒绝回调、过期回调
- 集成 `BrokerGateway` trait 调用（通过 `Box<dyn BrokerGateway>`）
- 状态机 100% 测试覆盖（符合 broker-gateway-architecture.md §11.1 要求）
- OrderManager 核心方法单元测试覆盖

**Non-Goals:**
- 不实现风控检查链（那是 P2.3c）
- 不实现 PostgreSQL 持久化（那是 P2.3e）
- 不实现 Broker Adapter 具体实现（那是 P2.3d）
- 不实现 gRPC 服务（那是 P2.3e）
- 不实现崩溃恢复逻辑（那是 P2.3e）

## Decisions

### D1: 状态机模型 — 枚举匹配而非泛型 DSL

**选择**：Rust 枚举 + `match` 实现状态转换矩阵，每个合法转换在 `transition()` 方法中用显式分支表达。

**备选**：`enum_dispatch` crate 或 petgraph 图结构。

**理由**：
- 枚举 + match 是 Rust 最自然的模式，编译期检查穷尽性
- 状态转换总数 ~12 条，显式枚举的可读性远高于图 DSL
- 无额外依赖
- 类型系统原生支持：`OrderStatusKind` 已定义，可直接复用

```rust
pub fn transition(&mut self, event: OrderEvent) -> Result<OrderStatus, Error> {
    match (&self.current, event) {
        (Pending, OrderEvent::Submit { exchange_id }) => {
            self.current = Submitted { exchange_order_id: exchange_id };
        }
        (Pending, OrderEvent::Reject { reason, code }) => {
            self.current = Rejected { reason, exchange_code: code };
        }
        // ... 其余分支
    }
}
```

### D2: OrderManager 内部状态存储 — `HashMap<String, ActiveOrder>`

**选择**：`HashMap<String, ActiveOrder>`，key 为 `client_order_id`。

**备选**：`Vec<ActiveOrder>` 线性扫描，或 `BTreeMap`。

**理由**：
- 订单数级预期 < 1000 并发，`HashMap` 的 O(1) 查找足够
- `client_order_id` 是幂等键，天然适合作为 lookup key
- 不需要有序遍历

### D3: OrderManager 与 Broker 解耦方式

**选择**：OrderManager 接受 `Box<dyn BrokerGateway>` 并在状态转换回调中调用 Broker。

**备选**：OrderManager 通过 trait 泛型参数 `B: BrokerGateway` 绑定。

**理由**：
- `Box<dyn BrokerGateway>` 允许运行时切换 Broker 实现
- 单进程内只有一个 BrokerGateway 实例，无需泛型编译膨胀
- 与 BrokerRegistry 的 `HashMap<String, Arc<dyn BrokerGateway>>` 一致

### D4: 幂等 client_order_id 生成

**选择**：`Uuid::new_v4()` 生成 v4 UUID 作为 `client_order_id`。

**备选**：数据库序列号、时间戳 + 随机数。

**理由**：
- UUID v4 的无冲突性满足幂等需求
- `uuid` crate 已在 `Cargo.toml` 中声明为 workspace dependency
- 无需数据库支持，Offline 可用

## Risks / Trade-offs

- **[正确性风险]** 状态机遗漏合法转换路径 → **缓解**：所有路径在 spec 中穷举列出，测试逐条覆盖
- **[设计风险]** OrderManager 与 BrokerGateway 的集成方式可能需要在 P2.3d 调整 → **缓解**：`Box<dyn BrokerGateway>` 接口抽象，实现变更不影响调用者
- **[性能]** 当前无持久化，进程重启后状态丢失 → **缓解**：P2.3e 才引入持久化，当前阶段的可接受 trade-off
