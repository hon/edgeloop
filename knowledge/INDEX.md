# 项目知识索引

> AI 排查 Bug 时的语义入口。**排查任何 Bug 前，先阅读本索引命中相关领域条目，获取该领域的完整上下文。**
>
> 阅读顺序：根据 Bug 关键词 → 查「领域速查表」→ 跳转到对应领域条目 → 阅读全貌 → 开始调试。
>
> 最后更新: 2027-01-01（admin-login-hint-and-logout：Admin 登录页 dev 预填凭据 + 顶栏用户名/退出；见 lesson-053）

---

## 领域速查表

| Bug 关键词 | 命中领域 |
|-----------|---------|
| 行情、K线、tick、OHLCV、ws-subscription、数据源、交易所、代理、proxy、fetch | [行情数据](#领域行情数据-market-data) |
| 扫描、信号、规则、RSI、MACD、技术指标、scanner、重试、retry | [策略信号](#领域策略信号-strategy-signal) |
| 订单、下单、交易、风控、仓位、执行、成交 | [订单执行](#领域订单执行-order-execution) |
| 同步、syncing、DuckDB、本地数据、pytdx、mootdx、Okx、TickFlow | [数据管道](#领域数据管道-data-pipeline) |
| 编排、路由、API、Fastify、gRPC、Agent、LLM、Dashboard | [编排与AI](#领域编排与-ai-orchestration) |
| 架构、分层、依赖、编译、部署、进程、构建、tsup、worktree | [架构总览](../openspec/specs/global/architecture-overview.md) |
| 时间戳、交易对、K线周期、branded type、数据格式 | 见 [AGENTS.md](../AGENTS.md) 数据格式规范 |
| 治理、orphan、spec 废弃、文档过时、skill 生命周期 | [文档治理](#治理基础设施) |

---

## 领域：行情数据 (Market Data)

> 多源行情数据的获取、标准化、实时订阅、历史查询。系统数据的起点。

### 核心 Specs

- `market-interface--data--local-data-store.md` — 本地数据存储抽象（PgDataStore, PG+TimescaleDB）
- `data-storage--sync-engine--pytdx-source.md` — 通达信数据源集成（pytdx）
- `data-storage--sync-engine--mootdx-source.md` — 通达信数据源集成（mootdx）
- `global/postgresql-timescaledb-migration.md` — PostgreSQL + TimescaleDB 迁移设计（✅ 全部完成）

### 数据流

```
各平台 API ──→ sync-engine ──→ PG+TimescaleDB ──→ PgDataStore ──→ 消费者
```

两表设计：Canonical 层（`kline_a` 统一 Schema + `data_source` 列区分来源）、Provider-Native 层。

### 关键决策

- [ADR-001](./decisions/ADR-001-duckdb-as-local-store.md) — 为什么选 DuckDB（已被 ADR-004 取代）
- [ADR-002](./decisions/ADR-002-canonical-provider-native-tables.md) — 为什么用 Canonical + Provider-Native 两层表设计
- [ADR-004](./decisions/ADR-004-postgresql-timescaledb-migration.md) — 迁移到 PG + TimescaleDB 统一存储

### 已知陷阱

- [lesson-001](./lessons/lesson-index.md#lesson-001nodejs-原生-fetch-不支持-https_proxy)：Node.js 原生 fetch 不走系统代理，需手撸 CONNECT 隧道
- [lesson-002](./lessons/lesson-index.md#lesson-002http-connect-代理隧道应复用连接)：代理连接不复用导致扫描中断（ECONNRESET）

### 代码入口

| 路径 | 职责 | 关键入口 |
|------|------|---------|
| `src/market-interface/data/` | 市场数据抽象层 | `PgDataStore` 类（PG+TimescaleDB） |
| `src/data-storage/sync-engine/` | 历史数据同步引擎 | `OkxAdapter`, `TickFlowAdapter`, `PytdxAdapter` |

### 相关领域

- [数据管道](#领域数据管道-data-pipeline) — sync-engine 是行情数据的消费管道
- [策略信号](#领域策略信号-strategy-signal) — 行情数据是策略信号的输入

---

## 领域：策略信号 (Strategy & Signal)

> 策略注册、信号计算、技术形态识别。Strategy Runner 是核心运行时框架，Scanner 作为应用层消费者。

### 核心 Specs

- `strategy-signal--strategy-runner/spec.md` — Strategy Runner 运行时框架（Continuous/One-shot 双模式、Indicator/Rule 分层）
- `services--scanner/spec.md` — Scanner 共享服务层（HTTP API 服务，详见 `services--scanner/spec.md`）
- `services--trading--aggregate.md` — 交易域聚合服务（`openspec/changes/consolidate-strategies-into-trading-service/specs/`，Fastify + 多路由模块）
- `services--trading--summary-core` — 交易总结后端核心闭环（Phase A：三表幂等建表 + RoundTrip 定时轮询结算 + 模板/总结 CRUD + FieldTypeRegistry 类型校验，无鉴权）
- `services--strategies--crud.md` — 策略 CRUD 能力（已归入 `services--trading--aggregate`，见 `openspec/changes/add-strategy-management/specs/`）
- `strategy-signal--strategy-runner--*` — 内置扫描规则实现（RSI、MACD、布林带、市场结构等，详见 `strategy-signal--strategy-runner--{name}/spec.md`）
- `strategy-signal--strategy-runner--market-structure-v2` — CHoCH 锚定的市场结构 V2 检测规则（`openspec/changes/add-market-structure-v2/specs/`）
- `strategy-signal--rules--*` — 内置扫描规则（已统一归入 strategy-runner）

### 数据流

```
PgDataStore ──→ Strategy Runner ──┐
               (runOneShot)        │
                                    ├──→ Scanner (services/scanner/) → Dashboard 展示
                                   │
               ──→ Strategy Runner ──┘ (Continuous 模式 → 编排层)

Scanner 获取标的列表：
  Scanner ──(HTTP)──→ Orchestrator GET /api/v1/market/symbols ──(SQL)──→ PG 表
  （Scanner 不再直接访问 PgDataStore，遵循 apps → orchestrator → 下层的依赖规则）
```

### 关键决策

- [ADR-001](./decisions/ADR-001-duckdb-as-local-store.md) — 为什么选 DuckDB（已被 ADR-004 取代）
- [ADR-002](./decisions/ADR-002-canonical-provider-native-tables.md) — 为什么用 Canonical + Provider-Native 两层表设计
- [ADR-004](./decisions/ADR-004-postgresql-timescaledb-migration.md) — 迁移到 PG + TimescaleDB 统一存储

### 已知陷阱

- [lesson-003](./lessons/lesson-index.md#lesson-003瞬态网络错误应重试而非直接失败)：单个合约网络错误不应终止整个扫描流程
- [BUG-011](./bugs/pattern-index.md#bug-011单一净值游标无法处理交错开平仓--fill_sz-回退不可靠--浮点残差阻断归零)：`round-trip-settler` 单一净值游标无法处理交错开平仓 + fill_sz 回退不可靠 + 浮点残差阻断归零 → 改用 LIFO 持仓账本 + 1e-9 容差 + fills 缺失回落 fill_sz 本身
- [lesson-045](./lessons/lesson-index.md#lesson-045持仓匹配-lifofifo-选择须用设计例子手推以-okx-逐行展示为真相源)：持仓匹配 LIFO/FIFO 选择须用设计给的具体例子手推，以 OKX 逐行展示为真相源，spec 写 FIFO 可能是错的

### 代码入口

| 路径 | 职责 | 关键入口 |
|------|------|---------|
| `src/strategy-signal/strategy-runner/` | 策略运行时框架 | `RunnerService`（Continuous 编排）、`runOneShot()`（一次性扫描）、`Strategy`/`Indicator`/`Rule` 接口 |
| `src/services/scanner/server/` | Scanner 后端服务 | 扫描请求处理，通过 `runOneShot()` 消费 Runner 能力 |
| `src/services/trading/server/` | 交易域聚合服务（含 strategies 路由模块） | `GET /api/strategies` 等，已合并原 `strategies/` 独立进程 |
| `src/strategy-signal/rules/` | 7 条内置扫描规则 | 已统一归入 `strategy-runner/src/rules/builtin/` |

### 相关领域

- [行情数据](#领域行情数据-market-data) — 数据输入源
- [编排与AI](#领域编排与-ai-orchestration) — Scanner 通过编排层暴露 API

---

## 领域：订单执行 (Order Execution)

> 订单管理、风控检查、执行路由。Phase 2.3a（Rust 基础设施）已完成。

### 核心 Specs

- `global/broker-gateway-architecture.md` — Broker Gateway 三层架构设计（Rust 核心 + TS 编排层）
- `trading-engine--core-types` — 核心交易类型定义（订单状态、持仓、账户、市场类型）
- `trading-engine--proto` — TradingEngine gRPC 服务定义（5 个 RPC 方法）
- `trading-engine--engine--order-state-machine` — 订单状态机（8 条合法转换 + 非法拒绝 + is_terminal）
- `trading-engine--engine--order-manager` — OrderManager 编排（submit_order/get_order/active_orders/状态更新）
- `trading-engine--broker--paper-broker` — PaperBroker 模拟交易所实现（Crypto/A-Stock/Forex 三种市场结算）
- `trading-engine--engine--risk-chain` — 风控检查链（RiskChain + 6 条内置规则，Phase 2.3d）

### 数据流（设计）

```
编排层 ──(gRPC)──→ 风控检查链 ──→ 订单状态机 ──→ Broker Adapter ──→ 交易所
   (TS)              │              (Rust)          (Rust 内嵌)
                     └── 幂等保护 + 崩溃恢复 + PostgreSQL 持久化
```

三层架构：
1. **第三层** `services/live-trading/` — TypeScript 编排（信号→下单决策、仓位管理、人机环）
2. **第二层** `trading-engine/core/` — Rust gRPC 引擎（订单状态机、幂等、风控、恢复）
3. **第一层** `trading-engine/core/src/broker/` — Rust Adapter（交易所 API 协议翻译）

### 关键设计决策

- 订单状态机：PENDING → SUBMITTED → FILLED/REJECTED/CANCELLED（落地 Rust 类型系统）
- 风控三级：预交易检查（阻塞式）、盘中监控（异步）、事后审计（分析）
- Adapter 模式：`BrokerGateway` trait + 工厂注册 + 配置驱动，复用 `SyncSource` 已验证模式
- 跨语言：TS ↔ Rust 通过 gRPC，protobuf 契约
- 测试要求：状态机 100% 覆盖 + PaperBroker 多市场集成测试 + gRPC 契约测试

详见 [broker-gateway-architecture.md](../openspec/specs/global/broker-gateway-architecture.md)

### 已知陷阱

- [lesson-041](./lessons/lesson-index.md#lesson-041dev-下-uuid-列写入失败default_user_id-须匹配列类型--seed-须产出-uuid-dev-用户)：dev 下 UUID 列写入失败根因——DEFAULT_USER_ID 须匹配列类型，seed 须产出 UUID dev 用户并回显；评审须先深潜真实 DDL
- [lesson-044](./lessons/lesson-index.md#lesson-044roundtrip-direction-by-posside-and-fills-fallback)：`round-trip-settler` 的 `settleOneRoundTrip` 不得写死 `side==='buy'` 开仓——`short` 是 sell 开空 / buy 平空；`runOnce` 的 fills LEFT JOIN 无匹配时须回落 `trade_orders.fill_sz` 本身，回落 0 会令 OKX 窗口外旧单整组丢失

### 代码入口

| 路径 | 职责 | 关键入口 |
|------|------|---------|
| `src/trading-engine/core/` | Rust 核心交易引擎（gRPC 独立进程） | `OrderManager`、`OrderStateMachine`、`RiskChain` |
| `src/services/live-trading/` | TS 交易编排服务（Fastify 独立进程，含 `/api/archive/*` 归档读取路由，前端主路径读本地 PG 降级实时 API） | `LiveTradingService`（接收策略信号，调用 gRPC）；`/api/archive/fills`、`/api/archive/orders`（读 PG trade_* 表） |

> 当前 `trading-engine/core/` 已完成 Phase 2.3a-f（Rust 基础设施 + 状态机 + PaperBroker + 风控 + PG + gRPC Server + Telemetry）。`services/live-trading/` 已完成 Phase 2.4（TS Fastify + gRPC 客户端 + LiveTradingService 编排层）。后续 Phase 3 聚焦实盘 Adapter + 性能优化。 |

---

## 领域：数据管道 (Data Pipeline)

> 历史数据同步引擎、本地持久化、数据 API。

### 核心 Specs

- `data-storage--sync-engine--*` — 同步引擎设计
- `data-storage--sync-engine--db-driven-sync` — DB 驱动的同步状态（增量进度真相源从 `sync.state.json` 迁移到 PG，2026-06-23 归档）
- `data-storage--sync-engine--trade-archive-schema` — 交易归档表 DDL（trade_fills / trade_orders / trade_position_snapshots，ADR-005 + lesson-035 FK 约束）
- `data-storage--sync-engine--trade-archive-fills` — `ArchiveService.syncFills` 成交同步到 `trade_fills`（DO NOTHING 幂等）
- `data-storage--sync-engine--trade-archive-orders` — `ArchiveService.syncOrders` 历史订单同步到 `trade_orders`（DO UPDATE 幂等更新状态）
- `data-storage--sync-engine--trade-archive-sync` — archive 模块自有 gRPC 客户端 + `resolveInstrumentId` / `parseInstrument` 基础能力
- `data-storage--sync-engine--trade-archive-read` — 前端通过 `live-trading` 服务的 `/api/archive/fills` 和 `/api/archive/orders` 读本地 PG 归档，冷启动降级实时 API（ADR-005 Phase 3 已完成：归档路线 + 实时回退 + syncing 状态）
- `data-storage--market-exchange` — 交易所/交易时段/交易日历元信息表结构
- `global/sync-engine-resilience.md` — 同步引擎容错设计
- `global/data-pipeline-restructure.md` — 数据管道重构
- `global/postgresql-timescaledb-migration.md` — PostgreSQL + TimescaleDB 迁移设计（✅ 全部完成）

### 数据流

```
外部 API ──→ adapters ──→ PgWriter ──→ PG+TimescaleDB ──→ PgDataStore ──→ 消费者
交易归档数据流：
trading-engine(gRPC) ──→ sync-engine archive ──→ PG trade_* 表 ──→ live-trading /api/archive/* ──→ 前端（冷启动降级实时 API）
```

### 关键决策与约束

- 适配器模式：`SyncSource` 接口统一
- 多源数据架构：Canonical + Provider-Native 两层 — 详见 [ADR-002](./decisions/ADR-002-canonical-provider-native-tables.md)
- 分页规范：Offset-based / Cursor-based
- [ADR-001](./decisions/ADR-001-duckdb-as-local-store.md) — 为什么选 DuckDB 而非 SQLite
- [ADR-003](./decisions/ADR-003-python-subprocess-integration.md) — Python 子进程集成模式
- [PG 迁移决策](../openspec/specs/global/postgresql-timescaledb-migration.md#13-决策) — 为什么选 PG17+TimescaleDB 替代 DuckDB（并发冲突、流式写入、长期演进）

### 已知陷阱

- [lesson-004](./lessons/lesson-index.md#lesson-004外部-api-交互必须有真实冒烟测试)：mock 测试通过 ≠ 真实环境能跑通，外部 API 必须有冒烟测试
- [lesson-012](./lessons/lesson-index.md#lesson-012duckdb-pauseresume-竞态导致索引损坏)：pause/resume 竞态导致两个 DuckDB 连接并发打开同一文件，索引损坏（DuckDB 单写入者模型）
- [lesson-016](./lessons/lesson-index.md#lesson-016timescaledb-hypertable-不支持事务回滚)：TimescaleDB Hypertable 写入绕过标准 PG 事务语义，测试隔离需用独立数据库 + DROP DATABASE 策略
- [lesson-017](./lessons/lesson-index.md#lesson-017postgresql-迁移实施的常见陷阱)：PG 迁移实战中的 3 个常见陷阱（端口冲突、ESM __dirname、chunk_time_interval 溢出、postgres.js 类型兼容）
- [lesson-020](./lessons/lesson-index.md#lesson-020架构分层边界违规的检测与修复模式)：模块迁移到新层级后必须清理旧依赖——即使只有一个 import 违反依赖规则也应修复
- [lesson-019](./lessons/lesson-index.md#lesson-019数据流静默中断guard-clause-与配置传播缺口)：Guard clause 静默返回空 + 配置未沿调用链传递，导致数据操作无报错无结果
- [lesson-021](./lessons/lesson-index.md#lesson-021增量同步的进度真相源应从持久化层派生)：JSON state 文件与 DB 平行作为决策输入会自然漂移，进度决策必须从 DB 派生
- [lesson-022](./lessons/lesson-index.md#lesson-022postgresjs-bigint-默认返回-string-隐式拼接陷阱)：postgres.js BIGINT 默认返回 string，算术上下文触发字符串拼接而非加法
- [lesson-023](./lessons/lesson-index.md#lesson-023pg-字符串比较区分大小写db-边界必须统一规范化)：PG = 区分大小写，DB 边界统一转大写，前端传小写查不出数据
- [lesson-026](./lessons/lesson-index.md#lesson-026postgres-js-多行-insert-超过-pg-参数上限)：postgres.js `this.sql(values, ...columns)` 将每行每列转为 SQL 参数，5000 行 × 14 列 = 70000 > PG 65534 硬限制，大批量 INSERT 必须分批
- [lesson-028](./lessons/lesson-index.md#lesson-028修复合并到-main-后必须重建-workspace-包的-dist)：tsx 源码运行 vs package main 加载编译产物形成双加载机制，代码修复后未重建 dist 导致生产仍跑旧代码
- [BUG-003](./bugs/pattern-index.md#bug-003静默提前返回阻断数据路径)：`fetchKlines` 中 guard clause 静默阻断增量同步数据路径
- [BUG-007](./bugs/pattern-index.md#bug-007postgres-js-多行-insert-超过-pg-参数上限)：postgres.js 批量写入超过 PG 参数上限，所有 insertXxx 方法均受影响
- [BUG-004](./bugs/pattern-index.md#bug-004调用链配置传播缺口导致修复失效)：`aggregateIntervalStatus` 的 autoSync 配置未从调用方传递，导致 BUG-002 修复失效
- [BUG-006](./bugs/pattern-index.md#bug-006状态真相源与持久化层分离导致漂移)：增量同步决策真相源（state 文件）与持久化层（PG）分离导致进度漂移，应从 DB 派生
- [lesson-035](./lessons/lesson-index.md#lesson-035归档记录类表应外键引用已存在的真相源表)：新增归档/记录表前先 grep migrations 确认实体是否已有规范真相源表，有则 FK 引用、不存原生字符串
- [lesson-037](./lessons/lesson-index.md#lesson-037vitest-mock-postgresjs-双形态调用-thenable-挂起)：vitest mock postgres.js 须区分 `sql(rows,...cols)` 函数式调用与模板标签两形态；结果对象绝不能挂 `.then`（会被 await 永久挂起）
- [lesson-038](./lessons/lesson-index.md#lesson-038归档路由响应结构须与实时路由对齐降级状态须在使用处复位)：归档路由响应 shape 须与实时路由一致否则两套映射函数；降级到实时 API 后 syncing 状态必须显式复位避免指示器滞留
- [lesson-036](./lessons/lesson-index.md#lesson-036迁移执行机制应扫描目录而非硬编码单文件)：迁移/批量执行机制不要硬编码单文件或文件清单，改为扫描目录 + NNN- 零填充前缀排序，新增文件自动纳入
- [lesson-049](./lessons/lesson-index.md#lesson-049所有迁移-ddl-必须落在被扫描的唯一目录)：所有 DDL 必须落在被扫描的 `sync-engine/migrations/` 唯一目录并带 `NNN-` 前缀；跨目录 DDL 会形成隐式顺序依赖（`users` 表留在 orchestrator 目录 → 全新库 `strategies.user_id` 外键报 `relation "users" does not exist`）
- [lesson-042](./lessons/lesson-index.md#lesson-042外部-api-时间字段必须防御性解析不能直接-new-date)：外部 API 时间字段（cTime/uTime/fillTime）必须经 Number() + isNaN 兜底后再 new Date()，postgres.js 序列化阶段 Invalid Date.toISOString() 抛 RangeError 导致整批 INSERT 崩溃
- [BUG-008](./bugs/pattern-index.md#bug-008脏时间字段导致-postgresjs-批量插入崩溃)：脏时间字段导致 postgres.js 批量插入崩溃，防御性解析必须在 mapper 层而非 writer 层完成
- PG 迁移四阶段计划见 [postgresql-timescaledb-migration.md](../openspec/specs/global/postgresql-timescaledb-migration.md)

### 代码入口

| 路径 | 职责 | 关键入口 |
|------|------|---------|
| `src/data-storage/sync-engine/` | 同步引擎 | `SyncSource` 接口、各 adapter、`DbWriter` 接口 |
| `src/data-storage/sync-engine/src/sink/` | 写入端 | `PgWriter`（postgres.js 批量写入） |
| `src/data-storage/sync-engine/migrations/` | PG 迁移 DDL（按文件名升序执行） | `000-users.sql`（users 表）、`001-init.sql`（7 表 + Hypertable）、`002-instruments.sql`（标的真相源）、`003-add-trade-archive.sql`（trade_fills / trade_orders / trade_position_snapshots） |
| `src/market-interface/data/` | 读取端 | `PgDataStore`（PG 连接池查询） |
| `src/ai-orchestrator/server/` | 编排层 | admin 路由通过 PgWriter 管理同步，health check PG 连通性 |
| `src/services/scanner/server/` | Scanner | 通过 orchestrator HTTP API 获取标的列表（不再直接读取 PG）|
| `docker-compose.yml` | PG 开发环境 | `timescale/timescaledb:latest-pg17` |

---

## 领域：编排与 AI (Orchestration & AI)

> 跨层调度的普通编排 → 渐进引入 AI。当前 Phase 2：Fastify 服务 + 硬编码路由 + JWT 认证。

### 核心 Specs

- `global/ai-orchestrator-foundation.md` — 编排层基础
- `ai-orchestrator--server--auth` — JWT 认证与用户管理（登录、RBAC 中间件、用户 CRUD）
- `global--database-url-config` — `DATABASE_URL` 唯一来源规范：禁止源码内明文凭据回退；缺失时 orchestrator 启动失败 / admin 同步路由报错 / Runner 降级跳过 DataStore
- `shared--core-types--user` — 用户身份类型定义（`User`、`UserRole`、`JwtPayload`）
- `apps--admin--auth-ui` — Admin 前端认证界面（登录页、用户管理页）
- `apps--admin--auth` — Admin 登录凭据引导与退出（dev 预填默认账号、顶栏用户名、退出流程）
- `apps--dashboard--*` — Dashboard 应用

### 数据流

```
Dashboard ──→ Fastify 路由 ──→ 下游工具 (Scanner / Engine / Market)
                    │
              ┌─────┴──────┐
              │  requireAuth  │ ← Bearer JWT 解析 → request.user
              │  requireRole()│ ← RBAC 角色守卫
              └──────────────┘
                    │
              POST /auth/login ──→ bcrypt.compare ──→ signToken ──→ { token, user }
              users 表 (PG) ←── /admin/users CRUD (admin only)

未来 Phase 4：LLM → Agent 循环 → 工具注册表 → 下游工具
```

### 关键设计决策

- **演化策略**：Phase 2 普通编排 → Phase 4 渐进引入 AI — 详见 [ADR-004](./decisions/ADR-004-orchestrator-http-transition.md)
- **认证模式**：JWT + RBAC。`JWT_SECRET` 环境变量驱动，未设置时兼容模式注入 `dev-user` admin 身份
- **角色层级**：`admin` > `trader` > `analyst` > `user`，通过 `requireRole(...allowedRoles)` 中间件工厂守卫路由
- **工具化接口**：`ToolDefinition` 从 Day 1 按最终形态定义
- **存储后端**：`PgWriter` 为 `DbWriter` 接口唯一实现，`SyncManager` 构造函数注入（Phase 1-3 完成）

### 已知陷阱

- [lesson-005](./lessons/lesson-index.md#lesson-005react-19-中-act-不自动-flush-settimeout)：React 19 测试中的 macrotask 问题
- [lesson-006](./lessons/lesson-index.md#lesson-006useref--usecallback-避免-stale-closure)：React stale closure 的标准解决方案
- [lesson-007](./lessons/lesson-index.md#lesson-007callback--promise-桥接丢失错误元数据)：回调到 Promise 桥接时丢失结构化错误信息
- [lesson-011](./lessons/lesson-index.md#lesson-011编排层-phase-22-实施决策经验)：proto 做契约 / 传输层按 Phase 适配 / 安全扫描不可跳过
- [lesson-012](./lessons/lesson-index.md#lesson-012duckdb-pauseresume-竞态导致索引损坏)：Admin 路由中 pause/resume 操作的 DuckDB 并发安全问题（跨域影响数据管道）
- [lesson-014](./lessons/lesson-index.md#lesson-014金融市场时间计算需考虑市场本地规则)：用 `Date.now()` 估算待同步 bar 对有收盘时间的市场（A 股）收盘后多算
- [lesson-015](./lessons/lesson-index.md#lesson-015面向用户的耗时必须-humanize-格式化)：原始毫秒值直接显示秒数不直观，必须 humanize 格式化
- [lesson-027](./lessons/lesson-index.md#lesson-027基础设施依赖不可用时的错误传播与故障排查)：Docker 升级/重启后容器不自动启动，错误信息逐层丢失形成静默故障，排查「服务在跑但数据不可用」时先检查容器状态
- [lesson-052](./lessons/lesson-index.md#lesson-052运行时配置缺失不得回退到源码内硬编码默认值)：读 `DATABASE_URL` 等配置禁止 `|| '<明文默认值>'` 兜底——漏配时静默连错库且凭据入源码；缺失行为按服务分 fail-fast / 路由 500+释放锁 / 降级 warn；无鉴权路由 500 只回通用文案
- [lesson-053](./lessons/lesson-index.md#lesson-053前端-dev-only-默认凭据调试开通用-importmetaenvdev-守卫)：Admin 登录页 dev 预填默认凭据用 `import.meta.env.DEV` 守卫（vite build 静态折叠，产物无凭据）；测试须 `vi.stubEnv('DEV', false)` 覆盖生产分支
- [BUG-004](./bugs/pattern-index.md#bug-004调用链配置传播缺口导致修复失效)：Admin 路由未传递 autoSync 配置给 `aggregateIntervalStatus`，`getEffectiveNow()` 因配置缺失回退到 `Date.now()`
- [BUG-005](./bugs/pattern-index.md#bug-005跨日时间窗口截断导致待同步归零)：A 股收盘时间 clamp 逻辑未检查 bar 所在日和 todayDay 是否同一天，跨日场景下待同步错误归零

### 代码入口

| 路径 | 职责 | 关键入口 |
|------|------|---------|
| `src/shared/core-types/src/user.ts` | 用户身份类型 | `User`, `UserRole`, `JwtPayload` 接口（不依赖 fastify） |
| `src/shared/auth/src/jwt.ts` | JWT 签发/校验 | `signToken()`, `verifyToken()`（已从 ai-orchestrator 下沉到 shared 层） |
| `src/shared/auth/src/middleware.ts` | 认证中间件 | `requireAuth()`（Bearer 解析）、`requireRole()`（RBAC 守卫）；`FastifyRequest.user` 模块增强的唯一归属 |
| `src/ai-orchestrator/server/src/routes/auth.ts` | Auth 路由 | `POST /auth/login`、`/admin/users` CRUD |
| `src/ai-orchestrator/server/src/routes/market.ts` | 市场数据路由 | `GET /api/v1/market/symbols` — 查询可用标的列表 |
| `src/data-storage/sync-engine/migrations/000-users.sql` | users 表 DDL（先于 001-init.sql） | UUID PK、username UNIQUE、password_hash、role CHECK |
| `src/apps/admin/web/` | Admin 前端 | `Login.tsx`、`Users.tsx`、`auth/token.ts`、`App.tsx`（`handleLogout`）、`Header.tsx`（用户名 + 退出） |
| `src/ai-orchestrator/` | 编排层 | Phase 2.2 建设 `server/`；市场查询路由 `routes/market.ts` |

---

## 快速参考

### 全局约定

| 约定 | 规范 |
|------|------|
| 时间戳 | Unix 毫秒 (`number`) |
| 交易对格式 | `EXCHANGE:BASE/QUOTE` |
| K线周期 | 日线以下小写 (`5m`)、日线以上大写 (`1D`) |
| 包命名 | workspace 包用两段式 scoped `@hon/edgeloop-<name>`；数据源插件 `market-data-{source}-plugin` |

> workspace 包名必须是两段式 scoped（`@hon/edgeloop-<name>`），不能在 scope 下再套一段子包路径——非法包名会被 pnpm 链接成嵌套目录，Node ESM/Vite/Vitest 按「包 + 子路径」解析失败。见 [lesson-050](./lessons/lesson-index.md#lesson-050workspace-包名必须两段式-scoped-命名)

### 架构原则

| 维度 | 一句话 |
|------|--------|
| 安全 | 不发生不该发生的事 |
| 可恢复 | 出事后能回到正确状态 |
| 可扩展 | 新能力不破坏旧能力 |
| 性能 | 快在正确的地方 |
| 可验证 | 正确性可被证明 |

### 构建与类型检查

- 根 `pnpm typecheck` = `pnpm build && pnpm -r --no-bail typecheck`；跨包类型来自各包 `dist/*.d.ts`，不要用根 `tsc --noEmit` 当门禁。见 [lesson-051](./lessons/lesson-index.md#lesson-051dts-构建失败多为未声明依赖的-ambient-模块增强)
- 基础类型包（`shared/core-types`）不得 `declare module` 未声明的第三方类型；`FastifyRequest.user` 增强唯一归属 `shared/auth/src/middleware.ts`

### 运行时环境变量

- `DATABASE_URL` 是运行时唯一数据库连接串来源（`.env` / 环境变量），`src/` 源码内禁止 `process.env.DATABASE_URL || 'postgres://...'` 明文回退。缺失时：orchestrator 启动失败、admin 同步路由 500（SSE 为 `complete` + `status: error`）且释放锁、sync-engine CLI 非零退出、strategy-runner 警告并跳过 DataStore（`/api/one-shot` 不可用）。见 `global--database-url-config` 与 [lesson-052](./lessons/lesson-index.md#lesson-052运行时配置缺失不得回退到源码内硬编码默认值)

### 依赖规则

```
apps → ai-orchestrator → strategy-signal → trading-engine → market-interface
                                                            ↘→ data-storage
```

- 上层可 import 下层，下层不能 import 上层
- `shared/` 被所有层引用，不引用任何业务层

### 共享层 Specs

- `shared--proto/spec.md` — gRPC 服务契约（TradingEngine + Scanner 服务定义），proto 做契约/HTTP 做传输
- `shared--telemetry/spec.md` — 基于 OpenTelemetry + Prometheus 的可观测性基础设施（初始化、追踪、指标、Fastify 插件、gRPC 拦截器）

---

## 治理基础设施

> 项目文档和 Skill 的生命周期治理。自动化检测、标记、废弃、归档已不反映当前架构的资产。

| 路径 | 职责 |
|------|------|
| `openspec/specs/global/doc-governance.md` | Spec Orphan 检测与生命周期治理规范（代码结构驱动） |
| `openspec/specs/global/skill-governance.md` | Skill 生命周期治理规范（引用/使用驱动） |
| `knowledge/meta/doc-governance-state.json` | Spec 治理持久化状态（orphan / deprecated 记录） |
| `.opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts` | Spec Orphan 检测脚本（2 级回退路径检测） |

### 治理工具

```bash
# 预览模式：查看哪些 spec 会被标记 orphan（不修改状态文件）
npx tsx .opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts --dry-run

# 执行扫描：持久化状态到 doc-governance-state.json
npx tsx .opencode/skills/knowledge-curator/scripts/spec-orphan-detector.ts
```

> **触发节奏**：Spec Orphan 检测集成在 knowledge-curator 全量模式中（每 10 个 /openspec-archive-change 或手动 `/knowledge-govern`），不参与轻型模式（每次变更后）。全量模式尚未实施前，可手动运行上述命令。
