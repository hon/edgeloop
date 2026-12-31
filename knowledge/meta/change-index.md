# 关键变更索引

> **目的**：按领域精选「影响深远的架构级变更」。
> **入选标准**：确立了新的架构模式/跨模块契约/关键设计决策的变更。
>
> 源文件：`openspec/changes/archive/`
> 最后更新: 2026-06-23（修正 scanner 迁移条目名称：to-apps → to-services）

## 行情数据域

| 变更 | 日期 | 为什么重要 |
|------|------|-----------|
| [`2026-06-06-add-okx-plugin`](../../openspec/changes/archive/2026-06-06-add-okx-plugin/) | 06-06 | 确立**数据源插件模式**：`SyncSource` 接口 + 命名规范 |
| [`2026-06-13-pytdx-source-integration`](../../openspec/changes/archive/2026-06-13-pytdx-source-integration/) | 06-13 | 引入 **Python 子进程集成模式** |
| [`add-mootdx-source`](../../openspec/changes/archive/2026-06-28-add-mootdx-source/) | 06-28 | 确立**渐进式数据源迁移模式**：不替换旧源，新增源并行验证；验证 Canonical 层多源并存架构 |

## 策略信号域

| 变更 | 日期 | 为什么重要 |
|------|------|-----------|
| [`2026-06-06-add-ta-rules`](../../openspec/changes/archive/2026-06-06-add-ta-rules/) | 06-06 | 确立**规则插件模式** |
| [`design-strategy-runner`](../../openspec/specs/strategy-signal--strategy-runner/spec.md) | 06-22 | 确立**策略运行时框架**：Strategy 注册契约、事件驱动评估、Indicator/Rule 分层、Continuous/One-shot 双模式。Scanner 迁移至共享服务层的前置条件 |
| [`2026-06-22-migrate-scanner-to-services`](../../openspec/changes/archive/2026-06-22-migrate-scanner-to-apps/) | 06-22 | Scanner 从平台层迁移到 `services/` 共享服务层，规则能力统一由 Strategy Runner 提供

## 数据管道域

| 变更 | 日期 | 为什么重要 |
|------|------|-----------|
| [`trade-data-archive-phase3`](../../openspec/changes/archive/2026-07-16-trade-data-archive-phase3/) | 07-16 | 确立**前端切数据源模式**：前端优先读本地 PG 归档（`/api/archive/*` → `live-trading` 服务），冷启动/归档不可用时降级实时 API + 展示「同步中」状态。完成 ADR-005 Phase 3。live-trading 服务新增 PG 归档代理职责 |
| [`2026-06-12-data-pipeline-restructure`](../../openspec/changes/archive/2026-06-12-data-pipeline-restructure/) | 06-12 | **数据管道重构** |
| [`2026-06-12-sync-engine-resilience`](../../openspec/changes/archive/2026-06-12-sync-engine-resilience/) | 06-12 | 确立**同步引擎容错设计** |
| [`pg-migration-phase0`](../../openspec/changes/archive/2026-06-19-pg-migration-phase0/) | 06-19 | 确立**PostgreSQL+TimescaleDB 迁移基础设施**（Docker Compose、7 表 DDL、Hypertable 分区策略、数据验证框架） |
| [`pg-migration-phase1`](../../openspec/changes/archive/2026-06-19-pg-migration-phase1/) | 06-19 | 确立 **`DbWriter` 接口抽象模式**：SyncManager 通过接口注入写入端，DuckDB/PG 双实现；引入 `DB_KIND` 环境变量路由 |
| [`pg-migration-phase2`](../../openspec/changes/archive/2026-06-29-pg-migration-phase2/) | 06-19 | 确立 **双后端消费者模式**：`PgDataStore` 查询层实现，Scanner/Orchestrator 通过 `DB_KIND` 和 union 类型松耦合切换 DuckDB/PG 读取端 |
| [`pg-migration-phase3`](../../openspec/changes/archive/2026-06-29-pg-migration-phase3/) | 06-19 | **彻底移除 DuckDB**：删除 DuckDBWriter/LocalDataStore (~758行)、移除 duckdb 依赖、简化所有 DB_KIND 路由至 PG only。确立 PG+TimescaleDB 为唯一存储后端 |

## 编排与 AI 域

| 变更 | 日期 | 为什么重要 |
|------|------|-----------|
| [`2026-06-14-ai-orchestrator-foundation`](../../openspec/changes/archive/2026-06-14-ai-orchestrator-foundation/) | 06-14 | 确立**编排层演化策略** |
| [`add-orchestrator-user-auth`](../../openspec/changes/archive/2026-06-28-add-orchestrator-user-auth/) | 06-20 | 确立**JWT + RBAC 认证模式**：`User`/`UserRole`/`JwtPayload` 共享类型、`requireAuth`/`requireRole()` 中间件、兼容模式 dev-user |

## 应用层

| 变更 | 日期 | 为什么重要 |
|------|------|-----------|
| [`2026-06-07-scanner-ui`](../../openspec/changes/archive/2026-06-07-scanner-ui/) | 06-07 | 确立**首个 Dashboard 应用模式** |
| [`2026-06-22-migrate-scanner-to-services`](../../openspec/changes/archive/2026-06-22-migrate-scanner-to-apps/) | 06-22 | Scanner 正式迁入共享服务层，确立**服务层消费平台层能力**的架构模式 |
| [`fix-scanner-boundary-violation`](../../openspec/changes/archive/2026-06-22-fix-scanner-boundary-violation/) | 06-22 | 修复 Scanner 对 market-interface 的直接依赖边界违规，确立 **apps → orchestrator HTTP API** 作为 apps 层访问数据层的唯一入口模式 |
| [`shared-ui-package`](../../openspec/changes/archive/2026-06-28-shared-ui-package/) | 06-24 | 确立**前端共享 UI 组件模式**：`src/shared/ui/` 统一管理跨应用的 hooks 和扫描器业务组件，消除了 3 个 app 之间的代码重复 |

## 交易执行域

| 变更 | 日期 | 为什么重要 |
|------|------|-----------|
| [`trading-engine-rust-infra`](../../openspec/changes/archive/2026-07-10-trading-engine-rust-infra/) | 07-10 | 项目**首次引入 Rust**，确立 `trading-engine/core` Rust crate 结构 + Cargo workspace；建立 **TS ↔ Rust gRPC 跨语言通信契约**（`trading-engine.proto`）；定义标准化订单/持仓/账户类型体系 |
| [`trading-engine-p2-3b-order-state-machine`](../../openspec/changes/archive/2026-07-10-trading-engine-p2-3b-order-state-machine/) | 07-10 | 确立**订单状态机模式**：枚举 match 驱动、8 条合法转换 + 非法拒绝、`OrderManager` 编排骨架（`submit_order`/`get_order`/`active_orders`/6 个状态更新方法） |
| [`trading-engine-p2-3c-paper-broker`](../../openspec/changes/archive/2026-07-10-trading-engine-p2-3c-paper-broker/) | 07-10 | **首个 BrokerGateway 实现**：内存撮合 PaperBroker，验证 trait 抽象正确性；支持 Crypto（即时成交）/ A-Stock（T+1 限制）/ Forex 三种市场结算规则 |
| [`trading-engine-p2-3d-risk-chain`](../../openspec/changes/archive/2026-07-10-trading-engine-p2-3d-risk-chain/) | 07-10 | 确立**风控规则插件模式**：`RiskRule` trait + `RiskChain` 注册器 + 6 条内置规则（MaxOrderAmount/MaxSlippage/RateLimit/MaxPosition/MinTradeQty/TradingHours），与 strategy-runner 规则插件模式对等；`OrderManager` 集成 execute_order 风控预检 |
| [`2026-07-10-trading-engine-p2-3e-pg-persistence`](../../openspec/changes/archive/2026-07-10-trading-engine-p2-3e-pg-persistence/) | 07-10 | 确立**Rust + sqlx 编译期 SQL 持久化模式**：PgOrderStore（订单 CRUD）+ IdempotencyStore（幂等保护）+ sqlx 迁移（`001_create_orders`/`002_create_idempotency_keys`）；OrderManager 可选 PG 集成（`with_pg()`/`recover()`/状态变更同步） |
| [`2026-07-10-trading-engine-p2-3f-grpc-server`](../../openspec/changes/archive/2026-07-10-trading-engine-p2-3f-grpc-server/) | 07-10 | 确立**Rust gRPC 网络服务模式**：`TradingEngineService` tonic Trait 实现（5 RPC 分发到 OrderManager/BrokerRegistry）；`trading-engine-server` 二进制入口（clap CLI + 可选的 PG 持久化 + graceful shutdown）；PM2 进程管理；使 TS 编排层可通过 gRPC 调用 Rust 交易引擎能力 |
| | [`live-trading-p2-4-integration`](../../src/services/live-trading/) | 07-10 | 确立**TS → gRPC → Rust 端到端集成模式**：`TradingEngineClient` gRPC 客户端包装器（protoLoader + typed wrapper + trace context 注入）、`LiveTradingService` 交易编排（市场校验 + 风控叠加 + 大额确认）；`shared/proto/engine.proto` 与真实 `trading-engine.proto` 对齐 |
| [`summary-auth-hardening`](../../openspec/changes/archive/2026-07-17-summary-auth-hardening/) | 07-17 | **鉴权下沉到 shared 层**：新建 `@hon/edgeloop-shared-auth`（signToken/verifyToken/requireAuth/requireRole），从 ai-orchestrator 与 services/trading 复用，消除重复实现；summary 路由接入 Bearer JWT 鉴权 + 越权 403 隔离（修正原 404 无法区分越权的缺陷） |
| [`trading-authz-extension`](../../openspec/changes/archive/2026-07-17-trading-authz-extension/) | 07-17 | 将 `summary-auth-hardening` 的 Bearer JWT + 越权 403 模式**对齐扩展到 strategies / pretrade 路由**；`pretrade_*.user_id` 升 `UUID REFERENCES users(id)`；根治 dev 下 DEFAULT_USER_ID 非 UUID 导致写入失败的现状 bug（seed 脚本补 UUID dev-user） |

## 前端基础设施

| 变更 | 日期 | 为什么重要 |
|------|------|-----------|
| [`grid-engine-foundation`](../../openspec/changes/archive/2026-06-28-grid-engine-foundation/) | 06-28 | 确立 **Grid Engine 抽象模式**：Schema/Registry/Adapter 三层解耦——业务层声明列意图，引擎负责渲染。Registry 模式与项目现有 IndicatorRegistry/RuleRegistry 体系统一。换 Grid 引擎只换 Adapter |
