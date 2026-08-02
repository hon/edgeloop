# edgeloop

**版本**: v0.4.2 · pnpm workspaces monorepo

Edgeloop 是一个多市场、多语言的量化交易系统。从多源行情接入、历史数据同步、策略信号扫描，到订单执行与风控管理，再到 AI 编排层——一条从数据到交易指令的完整管线。

> **项目名称来源**：取自 "edge"（市场边缘）+ "loop"（闭环），寓意把市场边缘的信号闭环回交易执行。

---

## 架构概览

### 六层架构

```
┌───────────────────┐
│  apps / 应用层     │  用户交互应用（Scanner 看板、Admin 管理后台）
├───────────────────┤
│  ai-orchestrator   │  编排层（Phase 2: Fastify + JWT → Phase 4: AI Agent）
├───────────────────┤
│  services          │  共享后端服务（Scanner、Trading 聚合服务、Live Trading）
├───────────────────┤
│  strategy-signal   │  策略运行时框架（Indicator/Rule 分层 + 7 内置扫描规则）
├───────────────────┤
│  trading-engine    │  核心交易引擎（Rust：订单状态机、风控、PaperBroker/OkxBroker）
├───────────────────┤
│  market-interface  │  多源行情抽象（DataStore、ws-subscription）
├───────────────────┤
│  data-storage      │  数据存储层（sync-engine + PostgreSQL/TimescaleDB）
└───────────────────┘
  shared/             跨层共享（core-types、telemetry、proto、ui、errors、grid-engine、auth）
```

**技术栈选型原则**：TypeScript 用于 Web 界面、编排层、I/O 密集；Rust 用于性能/安全关键路径；Python（未来）用于数据科学/回测。

**因子管线（5 层递进）**：

| 层级 | 名称 | 产出 | 代码映射 |
|------|------|------|---------|
| L1 | 原始行情 | `Candle`, Tick | `market-interface/data/` + `data-storage/sync-engine/` |
| L2 | 基础因子 | `IndicatorResult` | `strategy-signal/strategy-runner/src/indicators/` |
| L3 | 合成因子 | `FactorValue { value, confidence }` | `strategy-signal/strategy-runner/src/rules/` |
| L4 | 交易信号 | `1` / `-1` / `0` | `RuleJudgement.verdict` |
| L5 | 交易策略 | `Instruction` | `Strategy` 接口 + Phase 3 |

### 服务粒度

`src/services/` 下每个目录 = 一个独立 Fastify 进程。判定标准见 `AGENTS.md` §服务粒度规则 — 三个问题：独立扩缩容？独立部署节奏？进程级故障隔离？

- ✅ `services/scanner/` — 重型扫描服务（规则引擎、SSE 流）
- ✅ `services/trading/` — 聚合服务（strategies CRUD + trade-journal + premarket-scoring）
- ✅ `services/live-trading/` — 实盘交易执行（Phase 2.4）

### 数据流

```
各平台 API ──→ sync-engine ──→ Writer ──→ PostgreSQL + TimescaleDB ──→ DataStore ──→ Scanner / Orchestrator
```

---

## 快速开始

### 前置依赖

- **Node.js** (v20+)
- **pnpm** 10.8.1 (通过 `corepack` 启用)
- **Docker** (运行 PostgreSQL + TimescaleDB)
- **Python 3** + `uv` (A 股 pytdx/mootdx 数据源)

### 安装

```bash
# 克隆 + 安装依赖
git clone <repo-url>
cd edgeloop
corepack enable
pnpm install

# 启动数据库（PostgreSQL + TimescaleDB on 5433）
pnpm db:up

# 环境变量
cp .env.example .env
# 编辑 .env，填入 API 密钥（OKX、TickFlow）和 JWT_SECRET
```

### 本地开发

```bash
# 构建所有包
pnpm build

# 运行单元测试
pnpm test

# 启动各服务
pnpm scanner:start    # Scanner 服务 (PM2)
pnpm orchestrator:dev # 编排层 (热重载)
pnpm admin:dev        # Admin 前端 (Vite + React)
```

### 服务端口

| 服务 | 端口 | 说明 |
|------|------|------|
| ai-orchestrator | 4000 | Fastify 编排层 + Admin 前端 |
| scanner | 4001 | 多市场扫描服务 |
| trading | 4002 | 聚合服务（strategies/journal/premarket） |
| live-trading | 4003 | 实盘交易执行 |
| PostgreSQL | 5433 | TimescaleDB (docker) |

---

## 已实现功能

### Phase 1-2 ✅ 基础设施 + 核心交易链路

| 领域 | 功能 | 状态 |
|------|------|------|
| 数据存储 | Sync Engine（OKX、TickFlow、pytdx、mootdx） + PG+TimescaleDB 迁移 | ✅ |
| 行情接口 | DataStore 抽象（PgDataStore） | ✅ |
| 策略信号 | Strategy Runner（Continuous/One-shot + 7 规则：RSI、MACD、布林带、STOCH、MA 交叉、量价突增、市场结构） | ✅ |
| 共享服务 | Scanner、Trading 聚合服务 | ✅ |
| 交易引擎 | Rust 核心：订单状态机、PaperBroker、OkxBroker、风控链、gRPC、Telemetry | ✅ |
| 实盘交易 | LiveTradingService (TS Fastify + gRPC + 归档 API) | ✅ |
| 编排层 | Fastify + JWT + 数据源注册 + sync 管理 + 市场查询 | ✅ |
| 共享层 | core-types、telemetry、errors、grid-engine、auth、ui | ✅ |
| 前端 | Crypto Scanner Dashboard、Admin 管理后台 | ✅ |

### Phase 3-4 🚧 路线图

| 功能 | 计划 | 说明 |
|------|------|------|
| AI 编排 | Phase 4 | LLM 网关 → 工具注册表 → Agent 循环（渐进升级，下游零改） |
| ws-subscription | Phase 3+ | 实时行情订阅（Rust 独立进程） |
| Python 因子实验室 | Phase 5 | 回测引擎 + ML 模型（gRPC 服务） |
| buf 代码生成 | Phase 3+ | protobuf → TypeScript 类型生成 |

---

## 项目约定

### 数据格式

| 规范 | 格式 | 例 |
|------|------|----|
| 时间戳 | Unix 毫秒 (`number`) | `1719926400000` |
| 交易对 | `EXCHANGE:BASE/QUOTE` | `OKX:BTC/USD`, `TICKFLOW:600519/SH` |
| K线周期 | 日线以下小写 / 日线以上大写 | `5m`, `1h`, `1D`, `1W` |

### 依赖规则

```
apps → ai-orchestrator → services → strategy-signal → trading-engine → market-interface
                                                                       ↘→ data-storage
```

- 上层可 import 下层，下层不能 import 上层
- `shared/` 被所有层引入，自己不依赖任何业务层
- 跨层通信：编译期通过类型导入，运行期通过 gRPC / HTTP / NATS

### OpenSpec 工作流

所有代码变更（新增/修改/删除功能）必须走 OpenSpec 工作流：

```bash
# 1. 提案
pnpm openspec-propose   # 或 /opsx-propose

# 2. 实施（在隔离 worktree）
pnpm openspec-apply     # 或 /opsx-apply

# 3. 归档
pnpm openspec-archive   # 或 /opsx-archive
```

> **例外**：仅修改配置值或纯 UI 展示调整（文案、间距、导航顺序）可直接修改。详见 `AGENTS.md` 工作流规则。

### 测试规范

- **框架**: Vitest (`*.test.ts` / `*.test.tsx`)
- **位置**: `<module>/test/` 目录，与源码同层结构
- **命名**: 集成测试后缀 `.integration.test.ts`；E2E 后缀 `.e2e.test.ts`

---

## 关键文档

| 文档 | 说明 |
|------|------|
| [`AGENTS.md`](./AGENTS.md) | 项目约定（工作流、编码规范、架构原则） |
| [`openspec/specs/global/architecture-overview.md`](./openspec/specs/global/architecture-overview.md) | 系统架构总览（6 层 + 因子管线 + 依赖规则 + 迁移路线） |
| [`knowledge/INDEX.md`](./knowledge/INDEX.md) | 领域知识索引（5 个业务域速查表） |
| [`openspec/specs/knowledge-layer.md`](./openspec/specs/global/knowledge-layer.md) | 知识层维护规范 |
| [`DESIGN.md`](./DESIGN.md) | 设计系统（色板、排版、组件） |

### 领域速查

| Bug 关键词 | 命中领域 |
|-----------|---------|
| 行情、K线、数据源、代理、fetch | [行情数据](./knowledge/INDEX.md#领域行情数据-market-data) |
| 扫描、信号、RSI、MACD | [策略信号](./knowledge/INDEX.md#领域策略信号-strategy-signal) |
| 订单、下单、风控、仓位 | [订单执行](./knowledge/INDEX.md#领域订单执行-order-execution) |
| 同步、syncing、迁移 | [数据管道](./knowledge/INDEX.md#领域数据管道-data-pipeline) |
| 编排、Agent、Dashboard | [编排与AI](./knowledge/INDEX.md#领域编排与-ai-orchestration) |

---

## 开发环境

### 数据库

```bash
pnpm db:up       # 启动 PostgreSQL + TimescaleDB
pnpm db:reset    # 重置数据库
pnpm db:migrate  # 执行迁移（src/data-storage/sync-engine/migrations/*.sql）
```

数据库运行在 Docker 容器 `edgeloop-postgres`（端口 5433），迁移文件按 `NNN-*.sql` 命名升序执行。

### 数据源

| 数据源 | 适用市场 | 实现方式 |
|--------|---------|---------|
| OKX | 数字货币 | 直连 OKX REST API |
| TickFlow | A 股 | 直连 TickFlow HTTP API |
| pytdx | A 股 | Python 子进程（`execa` + NDJSON） |
| mootdx | A 股 | Python 子进程（pytdx 继任者） |

### 可观测性

项目已集成 OpenTelemetry 埋点（`shared/telemetry` + `trading-engine/core`），并通过 `prom-client` / `prometheus crate` 暴露 `/metrics` 端点。**注意：目前 `docker-compose.yml` 仅运行 PostgreSQL，未包含 Prometheus/Grafana 服务端** — 架构设计中规划了 Prometheus + Grafana 聚合，但尚未在本地开发环境搭建。

### PM2 进程管理

```bash
pnpm pm2:start    # 启动所有服务
pnpm pm2:stop     # 停止所有服务
pnpm pm2:restart  # 重启所有服务
pnpm pm2:status   # 查看状态
pnpm pm2:logs     # 查看日志
pnpm pm2:save     # 保存当前进程列表
```

---

## 目录结构

```
edgeloop/
├── src/
│   ├── apps/
│   │   ├── crypto/           # 数字货币 Scanner UI (React + Vite)
│   │   ├── a-shares/         # A 股 Scanner 应用
│   │   └── admin/            # Admin 管理后台
│   ├── services/
│   │   ├── scanner/          # 多市场扫描后端 (Fastify, PM2)
│   │   ├── trading/          # 聚合服务 (strategies CRUD, journal, premarket)
│   │   └── live-trading/     # 实盘交易执行 (Fastify + gRPC)
│   ├── ai-orchestrator/      # 编排层 (Fastify + JWT)
│   ├── strategy-signal/
│   │   └── strategy-runner/  # 策略运行时框架 (Indicator/Rule)
│   ├── trading-engine/
│   │   └── core/             # Rust 交易引擎 (订单状态机 + Broker + gRPC)
│   ├── market-interface/
│   │   ├── data/             # DataStore 抽象 (PgDataStore)
│   │   ├── plugins/          # 市场数据插件
│   │   └── ws-subscription/  # 实时行情订阅 (计划中)
│   ├── data-storage/
│   │   ├── sync-engine/      # 历史数据同步引擎 + migrations
│   │   └── local-db/         # 本地 DB 封装 (已迁移至 PG)
│   └── shared/
│       ├── core-types/       # TS 共享类型
│       ├── telemetry/        # OpenTelemetry 基础设施
│       ├── errors/           # 统一错误码
│       ├── proto/            # protobuf 定义
│       ├── ui/               # 前端共享组件库
│       ├── grid-engine/      # 数据网格抽象
│       └── auth/             # JWT 认证 (signToken/verifyAuth/requireRole)
├── openspec/                 # 设计规范
├── knowledge/                # 项目知识库
├── docs/                     # 文档
├── dashboard/                # 监控面板
├── .opencode/                # opencode 配置 + skills
├── docker-compose.yml        # PostgreSQL + TimescaleDB
├── pnpm-workspace.yaml       # workspace 包定义
└── package.json
```

---

## 测试

```bash
pnpm test                    # 运行所有单元测试
pnpm -r test -- --watch      # 监听模式
pnpm typecheck               # TypeScript 类型检查
pnpm lint                    # Biome 代码格式检查
```

---

## 许可证

[MIT](./LICENSE) © 2026 edgeloop contributors
