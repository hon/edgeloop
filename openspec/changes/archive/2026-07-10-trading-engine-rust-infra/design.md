## Context

当前 `src/trading-engine/` 仅有 `.gitkeep`，项目尚未引入 Rust。`broker-gateway-architecture.md` 完整规划了三层 Broker Gateway 架构，本变更为 Phase 2.3a——即 Rust 项目基础设施搭建。

本次引入是 edgeloop 项目中 Rust 的首次出现。因此不仅需要建 crate，还需建立统一的 Rust workspace、编译工具链配置、构建产物管理和 protobuf 跨语言契约机制。

## Goals / Non-Goals

**Goals:**
- 创建根 `Cargo.toml` workspace，收录 `trading-engine/core` crate
- `trading-engine/core` crate 包含核心领域类型（订单、持仓、账户、市场类型等）
- `trading-engine/core` crate 包含 protobuf gRPC 服务定义及编译流水线
- `.gitignore` 覆盖 Rust 构建产物
- 代码风格与 lint 配置（rustfmt + clippy）

**Non-Goals:**
- ❌ 不实现订单状态机逻辑（P2.3b）
- ❌ 不实现任何 Broker Adapter（P2.3c）
- ❌ 不实装 OrderManager 编排逻辑（P2.3e）
- ❌ 不实现 gRPC server main.rs 入口（P2.3f）
- ❌ 不修改任何现有 TypeScript/JS 代码或 pnpm workspace
- ❌ 现有 `ecosystem.config.js` 暂不添加 trading-engine 进程条目（等 P2.3f 再添加）

## Decisions

### D1：Rust Edition
- **选择**：`edition = "2021"`（当前稳定版，广泛兼容）
- **理由**：2024 edition 尚未稳定发布（截至 2026-07），2021 是广泛支持且工具链成熟

### D2：依赖选型

| 类别 | 库 | 理由 |
|------|-----|------|
| 异步运行时 | `tokio` (full) | Rust 生态事实标准，tonic 依赖 |
| gRPC 服务端 | `tonic` | 最成熟的 Rust gRPC 框架，与 tokio 深度集成 |
| gRPC 客户端 | `tonic`（复用） | 同一 crate 同时支持 server/client |
| protobuf 代码生成 | `prost` + `prost-types` | tonic 默认搭配，性能优异 |
| protobuf build | `prost-build` + `tonic-build` | 编译时生成 Rust 代码 |
| 十进制精度 | `rust_decimal` | 比 `bigdecimal` 更轻量，实现更安全，支持 serde |
| 日期时间 | `chrono` | Rust 生态事实标准，支持 serde |
| 序列化 | `serde` + `serde_json` | 配置反序列化、日志输出需要 |
| UUID | `uuid` (v7) | 幂等键生成需要 |
| 日志 | `tracing` + `tracing-subscriber` | 与项目 OpenTelemetry 策略一致 |
| 配置 | `serde` + 手写 deser | 配置文件少，无需引入 `config`/`toml` 等重型 crate |

### D3：Cargo 依赖管理策略
- 所有版本统一在 `Cargo.toml` workspace `[workspace.dependencies]` 段声明
- crate 内 `[dependencies]` 段引用 `workspace = true`
- 避免版本冲突，所有 crate 使用同一版本

### D4：模块组织

`trading-engine/core/src/` 下的模块对应 broker-gateway-architecture.md 的目录规划：

```
src/
├── lib.rs              # 模块声明 + 公共 re-export
├── state/
│   ├── mod.rs          # 状态模块入口
│   ├── order.rs        # OrderStatus, OrderStatusKind, CreateOrderParams
│   └── position.rs     # Position, AccountInfo
├── market_type.rs      # MarketType 枚举
├── broker/
│   ├── mod.rs          # BrokerGateway trait + BrokerCapabilities
│   └── registry.rs     # BrokerRegistry（骨架）
├── engine/
│   ├── mod.rs          # OrderManager 骨架
│   └── risk.rs         # RiskChain 骨架（trait + 结构体）
├── pb/                 # prost 生成的 protobuf 代码（编译时生成，不手动编写）
│   └── trading.rs      # — 由 build.rs 生成
├── pg/
│   └── mod.rs          # PostgreSQL 持久化骨架
└── telemetry/
    └── mod.rs          # 追踪骨架
```

模块声明使用 `#[path]` 引入方式或标准 `mod` 声明。骨架模块（engine、pg、telemetry、broker/registry）只需空结构体占位，标注 `// TODO: Phase 2.3b-f`。

### D5：protobuf 编译策略
- `proto/trading-engine.proto` 放在 crate 内，避免跨 crate 的 proto 路径解析
- `build.rs` 使用 `prost-build` + `tonic-build` 标准方式
- 生成的代码输出到 `src/pb/`（通过 `OUT_DIR` 环境变量，实际在 `target/build/` 中，但通过 `include!` 或在 `lib.rs` 中用 `pub mod pb { include!(...); }` 包含）
- gRPC 服务定义遵循 architecture-overview.md §4.4 跨语言调用策略

### D6：代码风格
- 使用 `rustfmt` 默认配置（不额外配置 style）
- 启用 clippy 默认 lint 集
- 所有 `pub` 类型必须写 doc comment
- CI 中通过 `cargo clippy --all-targets -- -D warnings` 强制

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| Rust 是项目新语言，团队无 Rust 经验 | P2.3a 仅定义类型 + proto，不涉及复杂生命周期/所有权；
后续逐步引入，每次只加一个模块 |
| protobuf 版本与 tonic/prost 兼容性 | 锁定三大件版本在 workspace 统一管理，升级时统一 bump |
| `rust_decimal` 精度不够或与后端 PG NUMERIC 不匹配 | `rust_decimal` 支持 28 位有效数字，PG NUMERIC 默认也是 28 位，一致；
如果未来需要更高精度可切换 `bigdecimal` |
| Rust 引入后 CI 时间增长 | Rust 编译慢，但仅 `trading-engine/core` 需要编译；
CI 中使用 `cargo test --workspace` 单次编译 |
