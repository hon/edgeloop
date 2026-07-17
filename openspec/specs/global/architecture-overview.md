# 系统架构总览

> 最后更新: 2026-07-07 | 版本: v12（§4 目录树标记 strategies 已归入 trading；知识层同步）

---

## 1. 核心原则

系统设计围绕五个维度展开，每个架构决策都需回答这五个问题：

| 维度 | 一句话定义 | 量化场景下的含义 |
|------|-----------|-----------------|
| **安全** | 不发生不该发生的事 | 风控拦截、权限校验、人机环确认、资金保护 |
| **可恢复** | 出事后能回到正确状态 | 进程崩溃后订单状态重建、断线行情回补、事件幂等 |
| **可扩展** | 新能力不破坏旧能力 | 新交易所、新策略、新数据源、新模型可插拔接入 |
| **性能** | 快在正确的地方 | 行情管道吞吐、信号扫描向量化、订单执行低延迟 |
| **可验证** | 正确性可被证明 | 回测与实盘一致、风控规则可测试、数据精度可追溯 |

**技术选型原则：用正确的语言解决特定的问题，AI 是系统的一等公民。**

| 语言 | 适用场景 |
|------|---------|
| **TypeScript** | Web 界面、编排层、数据抽象、I/O 密集型 |
| **Rust** | 性能关键、安全关键、高吞吐实时路径 |
| **Python** (未来) | 数据科学、回测研究、因子实验室、AI/ML 模型 |

---

## 2. 架构分层

```
┌──────────────────────────────────────────────────────────────────────┐
│  apps / 应用层                                                        │
│  面向用户的交互应用，对话式 AI 入口                                    │
│  Tech: TypeScript / Python                                            │
├──────────────────────────────────────────────────────────────────────┤
│  ai-orchestrator / 编排层                                              │
│  阶段一 (Phase 2)：跨层调度的普通 Fastify 服务，硬编码路由               │
│  阶段二 (Phase 4)：渐进引入 AI——LLM 网关 → 工具路由 → Agent 循环         │
│  Tech: TypeScript                                                     │
├──────────────────────────────────────────────────────────────────────┤
│  services / 共享服务层                                                 │
│  市场无关的业务流程编排，被所有市场共用。每个服务 = 独立 Fastify 进程     │
│  Scanner、盘前评分、交易复盘等后端服务                                  │
│  Tech: TypeScript                                                     │
├──────────────────────────────────────────────────────────────────────┤
│  strategy-signal / 策略与信号层                                       │
│  策略注册、信号计算、技术形态识别。计算热点可下沉 Rust napi             │
│  Tech: TypeScript + Rust (napi-rs)                                    │
├──────────────────────────────────────────────────────────────────────┤
│  trading-engine / 核心交易引擎                                        │
│  订单管理、风控检查、执行路由。安全 + 性能双重要求                     │
│  Tech: Rust (napi-rs + 独立进程)                                      │
├──────────────────────────────────────────────────────────────────────┤
│  market-interface / 市场接口层                                        │
│  多源行情抽象、实时订阅、历史数据查询                                  │
│  Tech: TypeScript + Rust (独立进程)                                   │
├──────────────────────────────────────────────────────────────────────┤
│  data-storage / 数据存储层                                            │
│  历史数据同步、本地持久化、数据 API                                    │
│  Tech: TypeScript                                                     │
└──────────────────────────────────────────────────────────────────────┘
```

`shared/`（跨层共享）：TypeScript 类型 + gRPC protobuf + 统一错误码 + OpenTelemetry 配置 + 前端共享 UI 组件库。

### 2.1 分层职责口诀

> **apps 管 UI 差异，services 管逻辑复用，shared/ui/ 管 UI 复用。三层各司其职，不互相渗透。**

| 层 | 一句职责 | 禁止放入 |
|----|---------|---------|
| `apps/{market}/web/` | **管 UI 差异** — 每个市场的专属界面，独立部署、独立演进 | 业务逻辑、后端服务代码（`server/`） |
| `services/{name}/server/` | **管逻辑复用** — 跨市场共享的后端编排，市场无关 | 前端 UI（`web/`）、市场特定硬编码 |
| `shared/ui/` | **管 UI 复用** — 跨 app 共享的前端组件、hooks、工具函数 | 业务组件、app 专属样式 |

> **新增市场 = 在 `apps/{market}/web/` 建 UI + 在 `config/markets.json` 加配置。后端逻辑放 `services/` 复用，不重复实现。**

### 2.2 服务粒度判定

> **每个功能 ≠ 独立进程。禁止 nanoservice 反模式——把每个业务功能都拆成一个独立 Fastify 进程。**

`src/services/` 下的每个目录 = 一个独立 Fastify 进程（独立端口、独立部署、独立生命周期）。**在 `services/` 下新建目录前，必须通过以下三问判定：**

| 判定条件 | 是 → 独立服务 | 否 → 继续判定 |
|---------|:--|:--|
| 该功能是否需要**独立扩缩容**策略？（QPS 数量级差异，如 scanner 比 journal 高 10 倍） | 独立服务 | → |
| 该功能是否有**独立部署节奏**？（如 premarket-scoring 开盘前集中发版，trade-journal 随版本发版） | 独立服务 | → |
| 该功能是否需要**进程级故障隔离**？（挂掉不应影响其他服务） | 独立服务 | **归入已有聚合服务，作为路由模块** |

**反例（违反此规则）：**

| ❌ 反模式 | 问题 | 应改为 |
|----------|------|--------|
| `services/strategies/` — 139 行 CRUD wrapper 独立进程 | 代码量 < 基础设施量，运维税过高 | 归入 `services/trading/` → `GET/POST /api/strategies` |
| `services/trade-journal/` — 几条日志查询路由独立进程 | 和 strategies 一样轻薄 | 归入 `services/trading/` → `GET /api/journal` |
| `services/premarket-scoring/` — 盘前评分计算独立进程 | 不和 scanner 一样重型 | 归入 `services/trading/` → `GET /api/premarket` |

**正例：**

| ✅ 合理独立服务 | 理由 |
|---------------|------|
| `services/scanner/` | 重型计算（规则引擎、SSE 流、11+ 源文件），QPS 可能远超其他服务，需要独立扩缩容 |
| `services/trading/`（聚合） | 多条轻量路由模块聚合在一个进程内，共用端口、部署、生命周期 |

**演进策略**：先在聚合服务中作为路由模块开发。当某个路由模块确实出现独立扩缩容/部署/隔离需求时，再拆分为独立服务。**拆比合容易得多**——聚合优先，拆分按需。

---

## 3. 因子管线（Factor Pipeline）

> 因子从原始行情到交易策略的五层递进模型。每一层只依赖它的下一层，不能跳级。

| 层级 | 专业名称 | 核心产出 | 数据依赖 | 代码映射 | 状态 |
|------|---------|---------|---------|---------|------|
| **L1** | 原始行情 (Raw Data) | `Candle`, Tick, 订单簿 | 交易所 / 行情源 | `src/market-interface/data/`（DataStore）<br>`src/data-storage/sync-engine/`（同步引擎） | ✅ |
| **L2** | 基础因子 (Raw Factor) | `IndicatorResult { values, latest }` | 依赖 L1 | `Indicator` 接口 (`src/strategy-signal/strategy-runner/src/indicators/`)<br>`ctx.compute()` 调用 | ✅ |
| **L3** | 合成因子 (Synthetic Factor) | `RuleJudgement { verdict, confidence }` | 依赖 L2（可组合 L3） | `Rule` 接口 (`src/strategy-signal/strategy-runner/src/rules/`)<br>`ctx.evaluateRule()` 调用链 | ✅ |
| **L4** | 交易信号 (Trading Signal) | `+1` / `-1` / `0` | 依赖 L3（阈值判断） | 混在 `RuleJudgement.verdict` 中（L3/L4 耦合，待分离） | ⚠️ |
| **L5** | 交易策略 (Trading Strategy) | `Instruction { type, symbol, qty, price }` | 依赖 L4 + 资金/风控参数 | `Strategy` 接口 + `Instruction` 类型<br>`src/strategy-signal/strategy-runner/src/core/types.ts` | 📋 |

### 3.1 命名约定

当前代码沿用了早期命名，与标准因子术语有偏差：

| 当前代码名称 | 建议术语 | 变更计划 |
|-------------|---------|---------|
| `Indicator` | Raw Factor（基础因子） | Phase 3 重命名 |
| `Rule` | Synthetic Factor（合成因子） | Phase 3 重命名 |
| `Rule.type='template'` | Meta Factor（高阶合成因子） | Phase 3 重命名 |
| `RuleJudgement` | FactorValue (L3) + Signal (L4) | Phase 3 拆分 |

> **说明**：命名改造成本高（涉及类型、接口、文档、spec 文件），按 `openspec/specs/strategy-signal--strategy-runner/spec.md` 的 Phase 规划在 Phase 3 统一执行。当前阶段（Phase 2）维持现有名称，但以下文档和讨论中按标准术语理解。

### 3.2 L3/L4 已拆分

`FactorValue` 独立表示 L3 合成因子输出（连续值 `value: [-1,1]`），`TradingSignal` + `toSignal()` 处理 L3→L4 离散化。
原有 `RuleJudgement` 保留为 `FactorValue` 的 `@deprecated` 别名，Phase 3 移除。

```typescript
// L3：合成因子产出连续值
interface FactorValue {
  factorId: string
  value: number          // [-1, 1]，连续因子值
  confidence: number     // [0, 1]，因子质量
}

// L4：信号层做离散化决策
type TradingSignal = 1 | -1 | 0
function toSignal(fv: FactorValue, longThreshold = 0.5, shortThreshold = -0.5): TradingSignal
```

### 3.3 因子组合规则

- **L2 → L2**：不允许（基础因子之间不互相依赖）
- **L2 → L3**：基础因子被合成因子通过 `ctx.compute()` 消费
- **L3 → L3**：合成因子可通过 `ctx.evaluateRule()` 组合其他合成因子（递归深度上限 5）
- **L3 → L4**：合成因子的连续值经阈值判断后离散化为信号（当前混在 `RuleJudgement.verdict` 中）
- **L4 → L5**：信号触发策略生成交易指令（Phase 3+）

### 3.4 L3→L3 递归保护

合成因子调用合成因子时，`createRuleContext(depth, maxDepth=5)` 跟踪递归深度。
达到 `maxDepth` 后 `evaluateRule()` 返回 `null`，防止 A→B→A 循环调用导致栈溢出。

---

## 4. 目录结构

已实现的模块用 `✅` 标注，计划中的用 `📋`，未展开的用 `🔲` 占位。

```
edgeloop/
├── src/
│   ├── apps/                            # 市场专属 UI（各市场独立部署）
│   │   ├── crypto/                ✅ 数字货币 Web UI（Scanner Dashboard 已移植）
│   │   ├── a-shares/              ✅ A 股 Scanner 应用（Fastify 后端 + React 前端）
│   │   ├── fcharts/               🔲 交易图表终端 (占位)
│   │   ├── notebook/              🔲 Python Jupyter (占位)
│   │   └── alerting/              🔲 告警系统 (占位)
│   │
│   ├── services/                         # 共享后端服务（市场无关，被所有市场共用）
│   │   ├── scanner/               ✅ 多市场扫描后端服务（重型，独立进程保留）
│   │   ├── trading/               ✅ 聚合服务（已收纳 strategies，未来扩展 trade-journal、premarket-scoring 等轻量路由）
│   │   └── live-trading/          ✅ 实盘交易执行（Phase 2.4 TS Fastify + gRPC → Rust trading-engine；Phase 3 新增 /api/archive/* 归档读取路由，前端读本地 PG 降级实时 API）
│   │
│   ├── ai-orchestrator/           ✅ Phase 2 已完成（Fastify + JWT + 数据源注册 + sync 管理）
│   │   ├── server/                 ✅ Fastify 服务（port 4000、JWT auth、Scanner 代理、sync CRUD、市场查询）
│   │   └── README.md              ← 描述演化策略：Phase 2 普通编排 → Phase 4 AI 编排
│   │
│   ├── strategy-signal/
│   │   ├── strategy-runner/       ✅ 策略运行时框架（Continuous/One-shot 双模式、Indicator/Rule 分层）
│   │   ├── scanner/               ✅ Scanner 后端服务（已迁移到 services/scanner/）
│   │   ├── rules/                 🔲（规则已统一归入 strategy-runner）
│   │   └── backtester/            🔲 回测引擎 (占位)
│   │
│   ├── trading-engine/            ✅ Phase 2.3+3 已完成（Rust 核心 + OKX 实盘）
│   │   ├── core/                  ✅ Rust 交易引擎（状态机、风控、PaperBroker、OkxBroker、PG、gRPC）
│   │   └── README.md              ← 当前仅占位
│   │
│   ├── market-interface/
│   │   ├── data/                  ✅ 市场数据抽象层（DataStore, PG+TimescaleDB）
│   │   ├── ws-subscription/       📋 实时行情订阅 (Rust 独立进程)
│   │   └── simulator/             🔲 仿真撮合 (占位)
│   │
│   ├── data-storage/
│   │   ├── sync-engine/           ✅ 历史数据同步引擎（Okx / TickFlow / pytdx）+ PG+TimescaleDB 迁移完成
│   │   ├── local-db/              ✅ 本地数据库封装（DuckDB，迁移至 PG+TimescaleDB 后废弃）
│   │   └── data-api/              🔲 历史数据 API (占位)
│   │
│   └── shared/
│       ├── core-types/            ✅ TS 共享类型
│       ├── telemetry/             ✅ OpenTelemetry 基础设施
│       ├── ui/                    ✅ 前端共享 UI 组件库（hooks、工具函数、扫描组件）
│       ├── grid-engine/            ✅ Grid Engine — 数据管理网格抽象层（Schema/Registry/Adapter）
│       ├── errors/                 ✅ 统一错误码 + AppError（已在使用，5 个消费者）
│       ├── proto/                  🟡 .proto 定义就绪（buf 代码生成 Phase 3+）
│       └── utils/                  🔲 从未创建（占位）
│
├── openspec/                      # 设计规范
├── docs/                          # 文档
├── data/                          # 运行时数据
├── .opencode/                     # opencode 配置与经验仓库
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.json
```

> **目录纪律**：未实现的层用单文件 `README.md` 占位，描述职责和建设前置条件。子模块目录仅在进入对应 Phase 的 Sprint 时才创建，不与当前状态脱节。

### 4.1 配置驱动的市场模型

`services/` 层的所有服务是**市场无关**的——它们通过 `source` 参数接收数据源标识，自身不做任何市场假设。市场定义集中在 `config/markets.json`：

```jsonc
// config/markets.json — 项目根级部署配置
{
  "markets": {
    "crypto": {
      "displayName": "数字货币",
      "enabled": true,
      "sources": [
        { "name": "okx", "displayName": "OKX", "type": "crypto" }
      ],
      "services": {
        "scanner": {
          "enabled": true,
          "defaultInterval": "1h",
          "defaultLookback": 90,
          "rules": ["volume_spike", "ma_cross", "rsi", "macd", "bollinger", "stochastic", "breakout"]
        },
        "premarket-scoring": { "enabled": true },
        "trade-journal": { "enabled": true },
        "live-trading": { "enabled": true }
      }
    },
    "a-shares": {
      "displayName": "A股",
      "enabled": true,
      "sources": [
        { "name": "tickflow", "displayName": "TickFlow", "type": "a-stock" },
        { "name": "pytdx", "displayName": "通达信", "type": "a-stock" }
      ],
      "services": {
        "scanner": {
          "enabled": true,
          "defaultInterval": "1D",
          "defaultLookback": 365,
          "rules": ["volume_spike", "ma_cross", "breakout"]
        },
        "premarket-scoring": { "enabled": true },
        "trade-journal": { "enabled": true },
        "live-trading": { "enabled": false }
      }
    },
    "forex": {
      "displayName": "外汇",
      "enabled": false,
      "sources": [],
      "services": {
        "scanner": { "enabled": false },
        "premarket-scoring": { "enabled": false },
        "trade-journal": { "enabled": false },
        "live-trading": { "enabled": false }
      }
    }
  }
}
```

**原则**：新增市场 = 加一段 JSON 配置，不改代码。配置变更需重启服务（热重载为未来优化项）。各服务启动时通过 `MARKET_CONFIG_PATH` 环境变量加载。

**配置归属规则**：
- 部署拓扑（哪些市场、哪些数据源、哪些服务启停）→ `config/markets.json`
- 市场特定的策略参数（如 Crypto RSI 超卖阈值 = 30）→ `config/markets.json` → `strategy.overrides` 段
- 算法固有参数（如 `period=14`）→ `strategy-signal/` 规则定义内，不放配置

### 4.2 数据同步与消费流程

```
各平台 API ──→ sync-engine ──→ Writer ──→ PostgreSQL + TimescaleDB ──→ DataStore ──→ 消费者 (Scanner / Orchestrator / 未来回测等)
```

迁移详情见 [`postgresql-timescaledb-migration.md`](./postgresql-timescaledb-migration.md)。迁移已全部完成（Phase 0-3 ✅）。

`sync-engine`（位于 `src/data-storage/sync-engine/`）是数据入口的唯一权威。它通过实现 `SyncSource` 接口的适配器直连各平台 API 拉取 K 线数据，经统一映射后通过 `Writer` 写入 PostgreSQL + TimescaleDB：

- **OkxAdapter** — 直连 OKX HTTP API，获取加密货币永续合约数据
- **TickFlowAdapter** — 直连 TickFlow HTTP API，获取 A 股 K 线数据，支持批量查询
- **PytdxAdapter** — 通过 Python 子进程（`execa`）调用 pytdx 库，直连通达信行情服务器获取 A 股数据，支持 TickFlow 不覆盖的 1h 周期
- **MootdxAdapter** — 通过 Python 子进程调用 mootdx（pytdx 的现代化继任者），内置多服务器自动发现和处理编码；数据写入 `kline_a` 表（`dataSource='MOOTDX'`）

消费者（如 Scanner）通过 Strategy Runner 的 one-shot API（内部使用 `DataStore`）读取 PG 中的历史 K 线数据执行扫描。标的列表则通过 orchestrator HTTP API（`GET /api/v1/market/symbols`）获取，避免 apps 层直接依赖 `market-interface`。

多源数据架构采用两层设计：Canonical 层（`kline_a` 等表统一 Schema + `data_source` 列区分来源）供核心消费者使用，Provider-Native 层（`pytdx_financial` 等源专属表）保留各源独特数据。详见 [`data-storage--sync-engine--pytdx-source`](../data-storage--sync-engine--pytdx-source/spec.md)。

---

## 4. 关键设计纵深

### 4.1 订单生命周期

订单是交易系统的第一公民。所有订单必须经过显式的状态机流转，禁止隐式状态跳变。

```
                    ┌─────────┐
                    │ PENDING │  ← 风控预检中
                    └────┬────┘
                         │ 风控通过
                    ┌────▼────┐
                    │SUBMITTED│  ← 已发送至 Broker
                    └────┬────┘
                         │
              ┌──────────┼──────────┐
              │          │          │
         ┌────▼───┐ ┌───▼────┐ ┌───▼────┐
         │ PARTIAL│ │ FILLED │ │REJECTED│
         │ _FILL  │ │        │ │        │
         └───┬────┘ └────────┘ └────────┘
             │  可再次部分成交
         ┌───▼────┐
         │ FILLED │
         └────────┘

  终态: FILLED | REJECTED | CANCELLED | EXPIRED
```

**状态转换规则：**

| 从 | 到 | 触发条件 | 约束 |
|----|----|---------|------|
| PENDING | SUBMITTED | 风控检查全部通过 | 不可跳过 |
| PENDING | REJECTED | 任一风控规则拒绝 | 记录拒绝原因 + 规则 ID |
| SUBMITTED | PARTIAL_FILL | Broker 返回部分成交 | 累计成交数量 ≤ 订单数量 |
| SUBMITTED | FILLED | Broker 返回全部成交 | — |
| SUBMITTED | REJECTED | Broker 拒绝（余额不足、市场关闭等） | 记录 Broker 原始错误码 |
| SUBMITTED | CANCELLED | 用户/AI 主动撤单成功 | 已部分成交的先转为 PARTIAL_FILL |
| SUBMITTED | EXPIRED | 订单有效期超时 | GTC 单不触发此转换 |
| PARTIAL_FILL | FILLED | 剩余部分全部成交 | — |
| PARTIAL_FILL | CANCELLED | 撤单成功 | 已成交部分保留 |
| PARTIAL_FILL | EXPIRED | 有效期超时 | 已成交部分保留 |

**幂等键设计：**

- 每笔订单生成全局唯一 `order_id`（格式：`{engine_id}-{timestamp}-{random}`）
- Broker 网关以 `order_id` 为幂等键去重
- 状态变更事件携带 `order_id` + `version`（单调递增），消费端检查版本号防乱序

**可恢复性设计：**

- 进程重启后，从持久化的订单表加载所有非终态订单（PENDING / SUBMITTED / PARTIAL_FILL）
- 对 SUBMITTED / PARTIAL_FILL 订单，主动向 Broker 查询最新状态并同步
- 状态同步完成前，该 symbol 的新订单进入排队等待

---

### 4.2 风控规则框架

风控不是一层，而是**每个执行点前的同步检查链**。规则分为三级：

#### 预交易检查（下单前，阻塞式）

| 检查类别 | 规则示例 | 拒绝动作 | 可配置 |
|---------|---------|---------|--------|
| 金额限制 | 单笔金额 > `max_order_amount` → 拒绝 | 拒绝下单 + 告警 | ✅ 按 symbol/用户 |
| 价格偏离 | 下单价格偏离最新成交价 > `max_slippage%` → 拒绝 | 拒绝下单 + 告警 | ✅ 按 symbol |
| 频率限制 | 同一 symbol 1 分钟内下单 > `max_freq` → 拒绝 | 拒绝下单 + 冷却 | ✅ 按 symbol/用户 |
| 持仓上限 | 下单后持仓量 > `max_position` → 拒绝 | 拒绝下单 + 告警 | ✅ 按 symbol |
| 最小交易量 | `qty < min_trade_qty` → 拒绝 | 拒绝下单 | ✅ 按 symbol/交易所 |
| 交易时段 | 非交易时段下单 → 拒绝 | 拒绝下单 | ✅ 按交易所日历 |

#### 盘中监控（下单后，异步检查）

| 检查类别 | 规则示例 | 触发动作 | 可配置 |
|---------|---------|---------|--------|
| 回撤限制 | 策略浮亏 > `max_drawdown%` | 平仓 + 暂停策略 | ✅ 按策略 |
| 波动率熔断 | symbol 瞬时波动 > `volatility_threshold` | 取消该 symbol 所有挂单 | ✅ 按 symbol |
| 保证金充足率 | 保证金占用 > `margin_limit%` | 拒绝新开仓 + 告警 | ✅ 按账户 |

#### 事后审计（交易后，异步分析）

| 检查类别 | 规则示例 | 触发动作 |
|---------|---------|---------|
| 异常交易 | 成交价偏离市场均价超阈值 | 记录 + 告警 |
| 合规检查 | 自成交 / 市场操纵嫌疑 | 记录 + 告警 + 人工审核 |

**风控执行流程：**

```
execute_order 请求
       │
       ▼
┌──────────────┐
│ 预交易检查链  │  ← 全部通过才放行
│ (顺序执行)    │     任一失败 → 返回 30001 + 失败规则 ID
└──────┬───────┘
       │ 通过
       ▼
┌──────────────┐
│ 发送至 Broker │
└──────┬───────┘
       │
       ▼
┌──────────────┐     ┌──────────────┐
│ 盘中监控      │────→│ 超出阈值     │──→ 平仓 / 撤单 / 暂停策略
│ (异步事件)    │     │ 发布告警事件  │
└──────────────┘     └──────────────┘
```

**风控规则的可验证性：**

- 每条规则必须有对应的测试用例（规则定义 + 边界条件 + 预期结果）
- 定期对历史数据进行"风控回放"，验证规则不会因市场变化而失效
- 风控参数变更走人机环确认流程

---

### 4.3 状态恢复与容错

#### 进程恢复矩阵

| 组件 | 崩溃影响 | 恢复策略 | 恢复时间目标 |
|------|---------|---------|------------|
| `ws-subscription` (Rust) | 实时行情中断 | PM2 自动重启 → 恢复 WS 订阅 → 回补缺失 K 线 | < 10s |
| `broker-gateway` (Rust) | 订单通道中断 | 重启 → 重建 gRPC → 查询未决订单状态 → 同步 | < 15s |
| `strategy-runner` (napi) | 信号计算中断 | 同进程重启（Node 重启）→ 状态从数据层重建 | < 30s |
| `risk-core` (napi) | 风控检查失败闭路（拒绝所有） | Node 重启 → 重新加载风控参数 | < 30s |
| `ai-orchestrator` (TS) | 编排中断 | 进程重启（PM2），无状态路由无需额外恢复 | < 10s |

#### 行情数据回补

```
ws-subscription 断连
       │
       ▼
记录断连时间戳 t_disconnect
       │
       ▼
重连成功，记录 t_reconnect
       │
       ▼
通过 REST API 拉取 [t_disconnect - buffer, t_reconnect] 的 K 线数据
       │
       ▼
以 (symbol, interval, timestamp) 为唯一键去重合并到实时流
       │
       ▼
恢复正常推送
```

#### 事件幂等消费

所有消息总线事件必须包含：

```typescript
interface EventEnvelope {
  event_id: string       // 全局唯一事件 ID
  event_type: string     // 事件类型
  aggregate_id: string   // 聚合根 ID (如 order_id)
  aggregate_version: number  // 聚合根版本号，单调递增
  payload: unknown       // 业务数据
  timestamp: number      // 事件发生时间 (Unix ms)
}
```

消费端通过 `(aggregate_id, aggregate_version)` 去重并检测乱序：
- `version == last_version + 1` → 正常消费
- `version <= last_version` → 重复事件，丢弃
- `version > last_version + 1` → 丢失中间事件，触发补偿查询

#### 关键状态持久化

以下状态必须在每次变更后立即落盘（DuckDB / SQLite）：

| 状态 | 存储键 | 用途 |
|------|-------|------|
| 订单 | `order_id` | 崩溃后恢复未决订单 |
| 持仓 | `symbol + strategy_id` | 恢复持仓视图 |
| 策略参数 | `strategy_id` | 恢复运行中策略 |
| 风控参数 | `rule_id` | 恢复风控规则配置 |
| AI 关键事件 | `trace_id` | 审计回溯 |

---

### 4.4 跨语言调用策略

#### 方案选择

| 方式 | 适用场景 | 延迟 | 隔离性 | 实现成本 |
|------|---------|------|--------|---------|
| **napi-rs 内嵌** | 频繁调用 + 计算密集热路径 | 纳秒级 | 差 (同进程) | 中 |
| **独立进程 (gRPC)** | 长连接 + 隔离需求 | 毫秒级 | 好 | 中高 |

#### napi-rs 硬性规范

Rust 通过 napi 被 TS 调用时，Rust 内部 `panic` 会导致**整个 Node 进程崩溃**。

**规范：**

1. 所有导出函数必须 `catch_unwind`，将 panic 转换为 `Result<T, Error>`
2. TS 侧调用 napi 函数时必须包裹 `try/catch`，收到错误后走降级逻辑
3. 使用 `napi-rs` 的 `tokio_rt` 特性，耗时计算 `spawn` 到 tokio 线程池，返回 `Promise`

```rust
#[napi]
fn compute_risk(params: RiskParams) -> Result<RiskResult> {
    std::panic::catch_unwind(|| {
        // 实际计算
    })
    .map_err(|_| napi::Error::from_reason("内部计算异常"))
}
```

#### 独立进程健康管理

| 阶段 | 方案 |
|------|------|
| 开发 / Phase 2 (TS 优先) | PM2 ecosystem.config.js，配置 `--restart-delay` + `max_restarts` |
| 生产 / Phase 3 (Rust 独立进程) | K8s sidecar 模式，liveness probe + readiness probe |

> Phase 2 期间不创建独立的 `process-manager/` 模块。PM2 覆盖进程看护需求；进入 Phase 3 后，K8s 接管进程管理，不再需要自定义进程看护。

#### gRPC 连接管理

- 连接池（每个目标进程 2-4 个 gRPC 长连接）
- `deadline` 超时（默认 5s，批量操作可放宽）
- 指数退避重试（复用 `market-data` 的 `withRetry` 模式）

---

### 4.5 通信协议职责边界

#### gRPC vs 消息总线

| 维度 | gRPC (请求-响应) | 消息总线 (异步事件) |
|------|-----------------|-------------------|
| 模式 | 同步/单向流 | 发布/订阅 |
| 典型用途 | 工具调用、查询、指令执行 | 行情推送、成交确认、风控告警 |
| 可靠性 | 超时 + 重试 | 按事件级别分级 |
| 延迟 | 毫秒级 | 亚毫秒~毫秒 |

**原则：** 需要返回值 → gRPC / 需要广播 → 消息总线 / AI 工具调用 → gRPC / 执行结果通知 → 消息总线

#### 消息总线选型：NATS JetStream

选择 NATS 而非 Kafka，理由：

- Phase 2-3 以单机/小集群部署为主，NATS 无需 Zookeeper/KRaft 等额外组件
- JetStream 提供持久化 + 重放能力，覆盖 L0-L3 所有可靠性级别
- 低延迟（亚毫秒），适配行情推送场景
- 后续可平滑升级到 Kafka（按 topic 粒度迁移）

#### 消息可靠性分级

| 级别 | 事件类型 | 保证 | 实现 |
|------|---------|------|------|
| L0 | 普通行情推送 | at-most-once | NATS core pub/sub |
| L1 | 信号触发、UI 更新 | at-least-once | NATS JetStream，消费端幂等 |
| L2 | 成交回报、订单状态变更 | at-least-once + 幂等 | JetStream + `(aggregate_id, version)` 去重 |
| L3 | 风控告警、资金变动 | exactly-once | JetStream + DB version check + 两阶段确认 |

#### Schema 管理

- 所有跨进程消息使用 `shared/proto/` 中定义的 protobuf 格式
- 禁止各层自行定义 JSON 格式的事件结构
- 使用 `buf` 管理 protobuf 的向后兼容性检查
- TypeScript 类型从 `.proto` 生成（`buf generate`），与 `shared/core-types/` 保持一致

---

## 5. 依赖规则

### 静态依赖（编译期）

```
apps → ai-orchestrator → services → strategy-signal → trading-engine → market-interface
                                                                          ↘→ data-storage
```

- 上层可 import 下层的类型和接口
- **下层不能 import 上层的任何代码**
- `ai-orchestrator` 可调用所有层暴露的工具
- `services/` 层的服务通过 HTTP 调用下层（`strategy-signal`、`trading-engine` 等），不引入编译期依赖
- `shared/` 被所有层引用，不能引用任何业务层

### 动态通信（运行时）

```
                                    ┌─ ── ── ── ── ─┐
                                     异步事件 (NATS)
 apps ──────────→ ai-orchestrator     JetStream
      │               │   │          └─ ── ── ── ── ─┘
      │    工具调用    │   │                │
      │  (gRPC/napi)  │   └────────────────┼──────────────┐
      ▼               ▼                    ▼              ▼
 ┌──────────┐   ┌──────────┐        ┌──────────┐   ┌──────────┐
 │strategy  │   │trading   │        │market    │   │data      │
 │tools     │   │engine    │        │interface │   │storage   │
 │          │   │tools     │        │tools     │   │tools     │
 └──────────┘   └──────────┘        └──────────┘   └──────────┘
```

引擎执行结果回传策略层，不走反向依赖：

```
trading-engine ──(NATS 事件)──→ strategy-signal
               ↑ 异步事件，不破坏编译期方向
```

AI Orchestrator 订阅风控事件，主动介入：

```
trading-engine ──(风控告警事件)──→ ai-orchestrator ──→ apps (推送通知)
```

---

## 6. 编排层策略：从普通编排到 AI 原生

编排层不是从零跳到 AI，而是**先用普通代码跑通链路，再渐进引入 AI 能力**。两个阶段共用同一套工具化接口契约，下游层感知不到调用者是硬编码路由还是 LLM。

### 6.1 演化路线

```
Phase 2 (普通编排)                     Phase 4 (AI 原生编排)
─────────────────────────              ─────────────────────────
Fastify 服务 + 硬编码路由               LLM 网关 + Agent 运行时
    │                                       │
    ├─ POST /scan  → strategy.scan()        ├─ LLM 理解意图
    ├─ POST /order → engine.execute()       ├─ 策略路由器分流
    └─ GET  /positions → engine.get()       ├─ 工具注册表匹配
                                             └─ Agent 循环执行

         共用同一套工具定义 (ToolDefinition) 和 gRPC 接口
         下游层不感知调用来源——对它们来说只是 gRPC 调用
```

**Phase 2（先跑通）**：`ai-orchestrator/` 是一个普通的 Fastify 服务，`server/` 中按业务场景硬编码路由，每个路由内部通过 gRPC 调用下游层的工具接口。此时模板中的 `ToolDefinition.description` 主要用于文档和人工理解，`requiredRole` 用于权限校验，`requiresConfirmation` 用于人机环。**没有 LLM、没有 Agent 循环、没有策略路由器。**

**Phase 4（引入 AI）**：在工具接口已稳定、链路已跑通的基础上，编排层逐步升级：

| Sprint | 交付 | 关键决策 |
|--------|------|---------|
| S1 | LLM 网关 (封装 OpenAI API) | 复用已有 gRPC 链路，先做 echo Agent |
| S2 | 工具注册表读取 `ToolDefinition` → 喂给 LLM function calling | 工具 Schema 契约测试（由 Phase 2 积累） |
| S3 | 多轮对话 + 策略路由器（确定性路径短路） | AI 安全边界验证 |
| S4 | Agent 订阅 NATS 事件（风控告警主动介入） | 事件驱动闭环 |

**演化的关键不变项**：`ToolDefinition` 接口格式、gRPC 契约、统一错误码、审计日志——这四个从 Phase 2 起就按最终形态定义，Phase 4 不需要改动。

### 6.2 核心原则

1. **工具化** — 每一层将自身能力暴露为结构化工具（`ToolDefinition`），无论调用者是代码还是 LLM，走的都是同一个 gRPC 接口
2. **策略路由器** — 确定性路径（"RSI<30 买入"）编译为固定执行计划，不走 LLM，控制 token 消耗（Phase 4 S3 引入）
3. **人机环** — 敏感操作生成待确认请求，人工确认后执行。Phase 2 硬编码触发，Phase 4 由 AI 生成
4. **嵌入推理** — 各层可嵌入轻量模型（异常检测、模式识别），不依赖编排层
5. **事件驱动** — 系统事件通过 NATS 广播，编排层可订阅并主动介入
6. **审计追溯** — 所有工具调用记录不可变日志，`trace_id` 全链路贯通

### 6.3 工具定义规范（Phase 2 起生效）

```typescript
interface ToolDefinition {
  name: string
  description: string           // 自然语言描述。Phase 2 供人阅读，Phase 4 喂给 LLM
  schema: JSONSchema            // 参数 Schema，标注精度、步长等边界条件
  requiredRole: 'user' | 'analyst' | 'trader' | 'admin'
  requiresConfirmation: boolean
}
```

**最小权限：**

```
scanner_agent  →  strategy-signal 工具  ✅
scanner_agent  →  trading-engine/execute_order  ❌
```

**人机环确认清单：**

| 操作 | 阈值 | 确认方式 |
|------|------|---------|
| 执行交易 | 金额 > 阈值 | Dashboard 弹窗确认 |
| 修改风控参数 | 任意变更 | Dashboard 弹窗确认 |
| 部署/启停策略 | 任意变更 | Dashboard 弹窗确认 |
| 资金划转 | 任意变更 | 双因素确认 |

**人机环流程：**

```
指令生成 (Phase 2: 硬编码 / Phase 4: AI) → requiresConfirmation?
    ├─ false → 直接执行
    └─ true  → 推送待确认 → 用户确认/拒绝 → 执行/取消 + 记录原因
```

> Phase 2 开启人机环校验；Phase 4 只是把指令生成端从硬编码换成了 AI，确认流程本身不变。

### 6.4 Agent 运行时流程（Phase 4 生效）

**确定性路径（不走 LLM）：**

```
用户: "监控 BTC RSI < 30 时买入 0.01 BTC"

策略路由器识别为确定性路径 →
  ├─ market.subscribe("BTC/USD", "1m")
  ├─ strategy.analyze_pattern("BTC/USD", "RSI")
  └─ 条件触发 → engine.execute_order(...) [需人工确认]
```

**非确定性路径（走 LLM Agent 循环）：**

```
用户: "分析过去一周 BTC 的走势并给出建议"

LLM 理解意图 → 规划工具调用 →
  ├─ data.query_history("BTC/USD", "1d", "7d")
  ├─ strategy.scan_market(["BTC/USD"], ["rsi", "macd"])
  └─ LLM 综合数据生成分析报告
```

### 6.5 各层工具化接口总览

| 层 | 工具 | 用途 | 批量 |
|----|------|------|------|
| **strategy-signal** | `scan_market(symbols[], rules)` | 执行规则扫描 | ✅ 批量 |
| | `get_signals(symbol, interval)` | 查询当前信号 | ⬜ 单标的 |
| | `analyze_pattern(symbol, pattern_type)` | 技术形态识别 | ⬜ 单标的 |
| **trading-engine** | `execute_order(symbol, side, qty, params)` | 执行交易 | ⬜ 需校验 |
| | `get_position(symbols[])` | 查询持仓 | ✅ 批量 |
| | `get_risk_metrics(portfolio_id)` | 风控指标 | ✅ 批量 |
| **market-interface** | `get_market_data(symbols[], interval)` | 获取行情数据 | ✅ 批量 |
| | `subscribe(symbols[], channel)` | 订阅实时行情 | ✅ 批量 |
| **data-storage** | `query_history(symbols[], interval, range)` | 查询历史数据 | ✅ 批量 |
| **ai-orchestrator** | `agent_chat(message, context)` | LLM 对话 | — |
| | `delegate_task(task_desc, tools)` | 子 Agent 委派 | — |

**工具设计原则：** 热点接口支持批量 symbol 输入 / 返回统一错误码（见附录）/ Schema 描述写清精度和边界条件。

---

## 7. 性能设计

### 热点预测

| 热点 | 位置 | 原因 |
|------|------|------|
| 行情处理管道 | `market-interface/ws-subscription` | 每秒数千条 tick |
| 信号扫描 | `strategy-signal/strategy-runner` | 数百 symbol 全量扫描 |
| 风控计算 | `trading-engine/risk-core` | 每次下单前同步检查 |
| 工具调用 | `ai-orchestrator` → 各层 | AI Agent 高频查询 |

### 优化方向

1. **批量接口优先** — 热点接口支持批量 symbol，Rust 层向量化计算
2. **异步非阻塞 napi** — `tokio_rt` 将耗时计算抛到线程池
3. **行情零拷贝** — Rust 独立进程通过共享内存传递数据给 TS，避免多次序列化
4. **避免过早优化** — `strategy-runner` 决策逻辑先保持 TS，用 telemetry 追踪确认热点后再 Rust 化

---

## 8. 可观测性

### 分布式追踪

- 每个工具调用生成 `trace_id`
- 通过 gRPC metadata 或 NATS 消息头跨进程/跨语言传递
- Jaeger / Grafana Tempo 串联 TS + Rust 完整调用链

```
[apps] ──trace_id──→ [ai-orchestrator] ──trace_id──→ [trading-engine]
                                                            │
                                                    [risk-core] (Rust)
                                                    trace_id 延续
```

### 指标暴露

| 组件 | 指标 | 工具 |
|------|------|------|
| TS 服务 | 请求延时、错误数、队列长度 | `prom-client` |
| Rust 进程 | 内存、CPU、调用延时 | `prometheus` crate |
| gRPC 调用 | 延时分布、错误率、重试次数 | 拦截器自动采集 |
| NATS | 积压、消费速率 | NATS 内置 metrics |

统一聚合到 Prometheus + Grafana。

### 审计日志（落实「可验证」原则）

所有工具调用记录到 `data-storage` 不可变审计表：

| 字段 | 说明 |
|------|------|
| `trace_id` | 全局追踪 ID |
| `agent_id` | 调用者身份 |
| `tool` | 工具名 |
| `params` | 请求参数 (JSON) |
| `result` | 执行结果 (JSON) |
| `timestamp` | Unix 毫秒时间戳 |

支持事后回溯："某个 AI Agent 在什么时间调用了什么工具，参数和结果是什么"。

---

## 9. 可验证性保障

量化系统与普通业务系统的本质区别：**错误不一定 crash，可能只是静默算错了 P&L**。

| 保障措施 | 说明 | 实施阶段 |
|---------|------|---------|
| 风控规则测试 | 每条风控规则有对应测试用例（输入 + 预期输出） | Phase 2.2 |
| 订单状态机测试 | 所有状态转换路径有覆盖测试 | Phase 2.2 |
| 回测-实盘一致性 | 同一段策略代码，回测结果与 paper trading 结果可对比 | Phase 2.3 |
| 数据精度校验 | 行情数据经多源融合/复权/时区转换后，采样比对原始值 | Phase 3 |
| Proto-TS 类型一致性 | `buf breaking` 检测 proto 变更 + TS 类型生成自动化 | Phase 2+ |
| 全链路集成测试 | Scanner → Strategy Runner → Paper Broker 端到端验证 | Phase 2.3 |

---

## 10. 项目当前状态

| 层级 | 功能 | 状态 |
|------|------|------|
| apps | Dashboard | ✅ 已实现 |
| apps | Crypto Scanner | ✅ 已实现（数字货币 Scanner UI，OKX 数据源） |
| services | Scanner | ✅ 已实现（多市场扫描后端，从 apps/scanner 迁入） |
| ai-orchestrator | 普通编排 (Fastify + JWT + 数据源注册 + sync 管理 + Scanner 代理) | ✅ 已实现（Phase 2） |
| ai-orchestrator | AI 能力 (LLM / Agent / 策略路由器) | ⬜ Phase 4 |
| strategy-signal | Strategy Runner（Continuous/One-shot、Indicator/Rule） | ✅ 已实现（Agent Engine 能力已合并至此） |
| strategy-signal | Scanner + 7 条规则 | ✅ 已实现 → 迁移至 services/scanner |
| trading-engine/core | Rust 核心引擎（类型系统 + gRPC 协议 + Broker 框架 + OkxBroker） | ✅ 已实现 |
| trading-engine | 订单管理 + PaperBroker + OkxBroker + 风控 + PG + gRPC + Telemetry | ✅ P2.3b-f + P3 OkxBroker 全部完成 |
| market-interface | 数据抽象 + DataStore | ✅ 已实现 |
| market-interface | ws-subscription (实时行情) | 🟡 接口预留 |
| data-storage | sync-engine + PG+TimescaleDB | ✅ 已实现 |
| shared | core-types + telemetry + errors + grid-engine + auth（JWT 鉴权，Bearer 解析 + 路由守卫） | ✅ 已实现 |
| shared | proto（buf 代码生成） | 🟡 定义就绪，代码生成待 Phase 3+ |
| shared | utils（占位） | 🔲 从未创建，需要时再说 |
| shared | ui (前端共享组件库) | ✅ 已实现 |

---

## 11. 迁移路线

### Phase 1 — 目录重构 + 基础设施 ✅ 已完成

- ✅ 分层目录结构 + `git mv` 保留历史
- ✅ `pnpm-workspace.yaml` 与 tsconfig paths 对齐
- ✅ OpenTelemetry 基础设施（`src/shared/telemetry/`）：追踪、指标、Fastify 插件
- ✅ Scanner 集成 telemetry（启动初始化 + `/metrics` 端点）
- ✅ PostgreSQL + TimescaleDB 迁移 Phase 0（Docker Compose、DDL、Hypertable 分区、验证脚本）
- ✅ 全量测试通过，合入 `main`

### Phase 1.5 — 存储层升级 ✅ 已完成

> PostgreSQL + TimescaleDB 四阶段迁移，详见 `openspec/specs/global/postgresql-timescaledb-migration.md`

| 阶段 | 内容 | 状态 |
|------|------|------|
| Phase 0 | Schema 兼容性预验证（Docker Compose、DDL、Hypertable、验证脚本） | ✅ 已完成 |
| Phase 1 | Writer + DbWriter 接口 + DuckDBWriter 适配 + DB_KIND 路由 | ✅ 已完成 |
| Phase 2 | DataStore + Scanner 切换 | ✅ 已完成 |
| Phase 3 | DuckDB 数据迁移 + 旧代码清理 | ✅ 已完成 |

### Phase 2 — 核心交易链路（已完成 Rust 先行方案）

> **实际执行**：通过 P2.3b-f 六个子 Phase 逐步实现了 Rust 交易引擎的完整栈。

#### Phase 2.3 — Trading Engine Rust 完整实现 ✅ 全部完成

| 子 Phase | 交付 | 归档 |
|---------|------|------|
| **P2.3a** | Rust workspace + crate 结构 + 核心类型系统（order/position/account） | ✅ |
| **P2.3b** | 订单状态机（OrderStateMachine + OrderEvent + 42 转换全覆盖） | ✅ |
| **P2.3c** | PaperBroker（内存撮合 + Crypto/A-Stock/Forex） + BrokerGateway + Registry | ✅ |
| **P2.3d** | 风控检查链（RiskChain + 6 条内置规则：MaxOrderAmount/MaxSlippage/RateLimit/MaxPosition/MinTradeQty/TradingHours） | ✅ |
| **P2.3e** | PG 持久化（OrderStore + IdempotencyStore + sqlx 迁移 + OrderManager recover） | ✅ |
| **P2.3f** | gRPC Server（TradingEngineService + 5 RPC + 二进制入口 + PM2 配置） | ✅ |
| **P2.3f-tel** | Telemetry（Prometheus 指标 + gRPC 拦截器 + tracing span 埋点） | ✅ |

**测试覆盖**：129 个测试（50 单元 + 79 集成），全部通过。

#### 已完成的后续 Phase

| Phase | 内容 | 交付物 | 状态 |
|-------|------|--------|------|
| **2.4** | **端到端集成** — TS gRPC 客户端 + LiveTradingService 编排层 | `services/live-trading/` Fastify 服务（6 REST API + TradingEngineClient） | ✅ **已完成** |
| **3** | **实盘 Broker Adapter** — OkxBroker (OKX REST API v5) | `trading-engine/core/src/broker/okx.rs` + 14 wiremock 测试 | ✅ **已完成** |

#### 待完成

| 步骤 | 内容 | 触发条件 |
|------|------|---------|
| 2.5 | **热点识别** — 基于 tracing 数据生成性能报告 | 实盘运行后 |
| 3+ | `ws-subscription` 实时行情 Rust 进程 | 实盘行情吞吐需求 |
| 3+ | `risk-core` napi-rs 风控计算 | 风控复杂度超 TS 预算 |

### Phase 3 — 实盘 Broker Adapter + 性能优化

**Broker Gateway 三层架构全部完成。** 已实现 PaperBroker（模拟盘）+ OkxBroker（OKX 实盘 REST API v5）。
后续聚焦剩余热点 Rust 化：

| 优先级 | 模块 | 模式 | 触发条件 |
|--------|------|------|---------|
| 🥇 | `strategy-runner` 热点路径 | napi-rs | 实盘后确认计算密集 |
| 🥇 | `ws-subscription` | 独立进程 | 实盘行情吞吐需求 |
| 🥈 | `risk-core` | napi-rs | 风控规则复杂度超 TS 性能预算 |
| ✅ | `broker-gateway` (PaperBroker + OkxBroker) | Rust 实现 | **P2.3b-f + P3 OkxBroker 已完成** |

此阶段需完成：Cargo workspace / `arch-guardian` 跨层边界规则 / Rust `catch_unwind` 硬性规范 / `trace_id` 传递

### Phase 4 — AI 编排层（渐进升级，非推倒重来）

Phase 2 的普通编排层已跑通全链路，Phase 4 在此基础上**替换调用端**：硬编码路由 → LLM 决策，下游层零改动。

详见 §6.1 演化路线。

### Phase 5 — Python 集成

- **当前阶段**：Python 已通过 `PytdxAdapter` / `MootdxAdapter` 的子进程模式集成。`sync-engine` 通过 `execa` 调用 `fetcher.py`，stdout NDJSON 通信。这是 Python 在系统中的**轻量级先行接入**——无服务进程、无 gRPC、无需运维，一次执行一个请求。
- **后续规划**：Python 服务放入对应层级（`strategy-signal/factor-lab/`、`apps/notebook/`），回测/模型服务包装为独立 gRPC 服务由 `ai-orchestrator` 调用，通过 NATS 与其他语言服务串联。ONNX 导出路径仅作为性能优化选项，不作为默认方案。

---

## 12. 语言与工具链

| 工具 | 管理范围 |
|------|---------|
| `pnpm` + `pnpm-workspace.yaml` | TypeScript/Node 包 |
| `cargo` workspace | Rust crate（Phase 3 引入） |
| `buf` | protobuf 管理、兼容性检查、TS 类型生成 |
| `poetry` / `uv` (未来) | Python 包（Phase 5 引入） |

---

## 附录 A：统一错误码体系

| 范围 | 层级 | 示例 |
|------|------|------|
| `1xxxx` | market-interface | `10001` 行情源不可用 |
| `2xxxx` | strategy-signal | `20001` 规则执行超时 |
| `3xxxx` | trading-engine | `30001` 风控拒绝, `30002` 订单被拒 |
| `4xxxx` | ai-orchestrator | `40001` LLM 超时, `40002` 工具未找到 |
| `5xxxx` | data-storage | `50001` 数据查询失败 |
| `9xxxx` | shared | `90001` 参数校验失败, `90002` 认证失败 |

所有跨语言调用（gRPC、napi）返回统一错误码，方便 AI Agent 根据错误码执行重试或降级策略。

## 附录 B：LLM 记忆分层

| 类型 | 范围 | 存储 | 容量控制 |
|------|------|------|---------|
| 短期记忆 | 当前对话轮次 | 内存 | 保留最近 N 轮 |
| 总结式记忆 | 已结束的对话 | LLM 压缩摘要 | 每 N 轮压缩一次 |
| 关键事件 | 交易决策、风控事件 | 持久化 (DuckDB) | 按时间范围保留 |

初期实现短期 + 关键事件持久化。总结式记忆和向量检索后续按需添加。
