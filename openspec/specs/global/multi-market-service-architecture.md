# 多市场服务架构设计

> ⛔ **已废弃** — 内容已合入 [architecture-overview.md](./architecture-overview.md) v8（2026-06-23）。
> 本文件保留 90 天供历史引用，届时删除。

> 版本: v1 | 状态: 已废弃 | 最后更新: 2026-06-23

---

## 1. 动机与目标

### 1.1 背景

edgeloop 最初以数字货币市场为起点构建了 Scanner、Dashboard 等应用。随着项目发展，需要支持多个市场（数字货币、A 股、外汇、港股等），每个市场都需要一套类似的工具集：

- **扫描器** (Scanner) — 多规则扫描标的，筛选匹配项
- **盘前检查打分** (Premarket Scoring) — 盘前/开盘前对标的进行综合评分
- **交易记录复盘** (Trade Journal) — 交易历史记录、回顾与分析
- **实盘交易** (Live Trading) — 策略信号触发的自动交易执行

当前架构中，Scanner 的 `server/` 已经实现了市场无关化（通过 `source` 参数抽象市场类型），但它被放在了 `apps/scanner/` 目录下，和一个不存在的 `web/` 前端混在一起。其他市场未来也需要 Scanner 功能，但不应该为每个市场重复实现一套 Scanner 后端。

### 1.2 目标

1. **服务共享** — Scanner、盘前检查、交易记录复盘等后端服务被所有市场共用，避免重复实现
2. **市场隔离** — 不同市场的数据、配置、规则相互独立，不互相影响
3. **配置驱动** — 新增市场只需加配置，不改代码
4. **部署灵活** — 每个服务可作为独立进程部署，也可合并部署
5. **渐进迁移** — 不破坏现有运行链路，逐步完成架构调整

### 1.3 非目标

- 本设计不涉及 UI 层的具体实现方案（各市场的 Dashboard 组织形式）
- 本设计不涉及单市场内部的多数据源策略（已由数据层的 `data_source` 字段解决）
- 本设计不涉及规则系统的扩展（由 `strategy-signal/strategy-runner` 负责）

---

## 2. 当前架构分析

### 2.1 现有分层结构

```
src/
├── apps/                 # 用户面向的应用层
│   ├── scanner/          #   Scanner 后端服务 (Fastify) + (可选) Web UI
│   │   ├── server/       #     HTTP API (POST /scan, /api/scan-all)
│   │   ├── web/          #     (已删除或待迁移)
│   │   └── ...
│   ├── dashboard/        #   Dashboard 仪表盘
│   └── admin/            #   管理后台
│
├── ai-orchestrator/      # 编排层：路由 + 认证 + 市场标的查询
├── strategy-signal/      # 策略与信号层 (strategy-runner, rules)
├── trading-engine/       # 核心交易引擎
├── market-interface/     # 市场接口层 (PgDataStore, plugins)
├── data-storage/         # 数据存储层 (sync-engine)
└── shared/               # 跨层共享 (core-types, telemetry)
```

### 2.2 关键观察

**Scanner 已实现市场无关化**：

```typescript
// scanner-service.ts — source 参数是唯一市场抽象
export interface ScanRequest {
  source: string      // 'okx' | 'tickflow' | 'pytdx' — 驱动数据路由
  symbols: string[]
  interval: string
  from: number
  to: number
  rules: ScanRuleConfig[]
}
```

**数据层已实现市场路由**：

```typescript
// pg-store.ts — 按 exchange 自动分流
const A_STOCK_EXCHANGES = new Set(['TICKFLOW', 'PYTDX'])
if (A_STOCK_EXCHANGES.has(exchange)) {
  return this.queryAKline(...)     // → kline_a 表
}
return this.queryCrypto(...)       // → kline_crypto 表
```

**编排层已实现多源标的查询**：

```typescript
// market.ts — orchestrator 同时查 crypto 和 A 股
const crypto = await sql`SELECT ... FROM kline_crypto WHERE exchange = ${source}`
const aStock = await sql`SELECT ... FROM kline_a WHERE data_source = ${source}`
```

**结论**：基础设施层已经支持多市场，但应用层的目录结构尚未反映这种能力。

### 2.3 当前架构的问题

| 问题 | 表现 |
|------|------|
| `apps/scanner/` 语义模糊 | 它是一个后端服务（Fastify HTTP API），不是"用户面向的应用" |
| 服务与 UI 耦合 | `server/` 和 `web/` 同目录，但服务本身市场无关、UI 才需要市场专属 |
| 新市场无从放置 | 如果新增数字货币 Scanner UI，没有清晰的位置让它引用共享 Scanner 服务 |
| 服务边界不清晰 | Scanner 外的其他服务（盘前检查、复盘）将来放哪里？ |

---

## 3. 目标架构：五层模型

### 3.1 分层总览

```
┌─────────────────────────────────────────────────────────────────────────┐
│  表示层 · Presentation                                                 │
│  src/apps/{market}/web/                                                │
│  市场专属的 UI 界面，每个市场独立部署                                    │
│  职责: 用户体验、市场配置展示、API 调用编排                               │
├─────────────────────────────────────────────────────────────────────────┤
│  安全网关 · Gateway                                                     │
│  src/ai-orchestrator/                                                  │
│  统一 API 入口，认证 + 路由 + 跨服务聚合                                  │
│  职责: JWT 认证、请求路由到 services/、市场标的查询、数据同步管理           │
├─────────────────────────────────────────────────────────────────────────┤
│  共享服务层 · Services                                                  │
│  src/services/{name}/                                                   │
│  市场无关的业务流程编排，被所有市场共用                                    │
│  职责: 扫描编排、评分计算、交易记录、交易执行                              │
│  每个服务 = 独立 Fastify 进程                                            │
├─────────────────────────────────────────────────────────────────────────┤
│  领域层 · Domain                                                       │
│  src/strategy-signal/  src/trading-engine/                              │
│  核心业务逻辑，不感知市场类型                                             │
│  职责: 规则计算(RSI/MACD)、信号生成、订单执行、风控检查                    │
├─────────────────────────────────────────────────────────────────────────┤
│  基础设施层 · Infrastructure                                            │
│  src/market-interface/  src/data-storage/                               │
│  数据访问与同步                                                         │
│  职责: K 线查询、数据同步、标的列表                                       │
└─────────────────────────────────────────────────────────────────────────┘

跨层共享: src/shared/ (core-types, telemetry, proto, errors)
配置驱动: config/markets.json (定义各市场的数据源、服务启停、默认参数)
```

### 3.2 与当前架构的对应关系

| 新架构 | 当前架构 | 变化 |
|--------|---------|------|
| `apps/{market}/web/` | `apps/scanner/web/` + `apps/dashboard/` | **重组** — 按市场组织 UI |
| `ai-orchestrator/` | `ai-orchestrator/` | **不变** |
| `services/scanner/` | `apps/scanner/server/` | **迁移** — 从 `apps/` 移入 `services/` |
| `services/premarket-scoring/` | — | **新建** |
| `services/trade-journal/` | — | **新建** |
| `services/live-trading/` | — | **新建** |
| `strategy-signal/` | `strategy-signal/` | **不变** |
| `trading-engine/` | `trading-engine/` | **不变** |
| `market-interface/` | `market-interface/` | **不变** |
| `data-storage/` | `data-storage/` | **不变** |
| `shared/` | `shared/` | **不变** |
| `config/markets.json` | — | **新建** |

---

## 4. 共享服务层详解

### 4.1 服务列表（初始）

| 服务 | 目录 | 端口 | 职责 | 依赖 |
|------|------|------|------|------|
| **Scanner** | `services/scanner/` | 3000 | 多规则扫描标的，返回匹配列表 | strategy-runner (one-shot API) |
| **Premarket Scoring** | `services/premarket-scoring/` | 3010 | 盘前综合评分（多维度加权） | strategy-runner, PgDataStore |
| **Trade Journal** | `services/trade-journal/` | 3020 | 交易记录查询、复盘分析 | PgDataStore (交易表) |
| **Live Trading** | `services/live-trading/` | 3030 | 策略信号 → 交易执行 | trading-engine |

### 4.2 服务设计原则

1. **市场无关** — 所有服务通过 `source` 或 `market` 参数接收市场类型，自身不做任何市场假设
2. **无状态** — 服务本身不持有状态（状态由 PgDataStore / trading-engine 持有），可水平扩缩容
3. **独立部署** — 每个服务是独立的 Fastify 进程，可单独 build/deploy/scale
4. **HTTP 通信** — 服务间通过 HTTP 调用，与上下游保持同一种通信模式（当前已是 HTTP）

### 4.3 Scanner 服务契约（现有，保持不变）

```typescript
// 请求
interface ScanRequest {
  source: string                    // 'okx' | 'tickflow' | 'pytdx' | 'oanda' ...
  symbols: string[]
  interval: string
  from: number
  to: number
  rules: ScanRuleConfig[]
}

// 响应
interface ScanResponse {
  matched: MatchedSymbol[]
}

// 端点
POST /scan              // 同步扫描
POST /api/scan-all      // 全市场扫描（通过 orchestrator 获取标的列表）
POST /api/scan-all/stream  // SSE 流式全市场扫描
GET  /api/rules         // 获取可用规则列表
```

### 4.4 新增服务契约示例（占位）

```typescript
// Premarket Scoring
interface ScoreRequest {
  source: string
  symbols: string[]
  metrics: ScoreMetric[]  // 评分维度
}

interface ScoreResponse {
  scores: SymbolScore[]
}

// Trade Journal
interface JournalQuery {
  source?: string
  symbol?: string
  from: number
  to: number
}

interface JournalResponse {
  trades: TradeRecord[]
}
```

---

## 5. 安全网关层（Orchestrator）

### 5.1 角色定位

Orchestrator 不是"挡在 services 前面的屏障"，而是**为面向用户的请求提供认证 + 路由的便利入口**。内部自动化系统（cron 同步、交易机器人）可以直接调用 services。

```
用户请求（需要认证）                   内部请求（不需要认证）
┌─────────────────────┐               ┌──────────────────────┐
│ Dashboard            │               │ cron / trading bot   │
│     │                │               │     │                │
│     ▼                │               │     ▼                │
│ orchestrator (auth)  │               │ services/scanner     │
│     │                │               │ services/premarket   │
│     ▼                │               └──────────────────────┘
│ services/scanner     │
└──────────────────────┘
```

### 5.2 路由职责

| 当前路由 | 目标 | 说明 |
|---------|------|------|
| `POST /api/v1/scan` | → `services/scanner:3000/scan` | 同步扫描 |
| `POST /api/v1/scan/stream` | → `services/scanner:3000/api/scan-all/stream` | 流式扫描 |
| `GET /api/v1/market/symbols` | 直查 PG | 标的列表查询（不经过 services） |
| `POST /api/v1/premarket` | → `services/premarket-scoring:3010/score` | 盘前评分（新增） |
| `GET /api/v1/trades` | → `services/trade-journal:3020/trades` | 交易记录（新增） |

### 5.3 配置驱动的路由注册

```typescript
// orchestrator 启动时加载 config/markets.json
// 根据市场配置决定注册哪些服务路由

const marketConfig = loadMarketConfig()
if (marketConfig.isServiceEnabled('crypto', 'scanner')) {
  registerScannerProxy(app, 'http://services-scanner:3000')
}
if (marketConfig.isServiceEnabled('crypto', 'premarket')) {
  registerPremarketProxy(app, 'http://services-premarket:3010')
}
```

---

## 6. 配置驱动设计

### 6.1 市场配置文件

```jsonc
// config/markets.json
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

### 6.2 配置加载

- 各服务启动时从固定路径加载配置文件（如 `../../config/markets.json`）
- 也可通过环境变量 `MARKET_CONFIG_PATH` 覆盖
- 配置变更需要重启服务（热重载为未来优化项，当前不要求）

---

## 7. 数据流

### 7.1 扫描数据流（用户请求路径）

```
用户 (Dashboard)
  │
  │ POST /api/v1/scan  { source: "okx", symbols: ["OKX:BTC/USDT"], rules: [...] }
  │ Authorization: Bearer <jwt>
  ▼
ai-orchestrator (端口 4000)
  │
  │ JWT 验证 → 通过
  │ 路由到 scanner 服务
  │ POST /scan { source: "okx", symbols: [...], rules: [...] }
  ▼
services/scanner (端口 3000)
  │
  │ 1. (可选) 调 orchestrator GET /api/v1/market/symbols?source=okx 获取标的列表
  │ 2. 调 strategy-runner POST /api/one-shot
  ▼
strategy-signal/strategy-runner (端口 3001)
  │
  │ 通过 PgDataStore 查询 kline_crypto 表
  │ 执行规则 (RSI, MACD, ...)
  │ 返回匹配结果
  ▼
结果逐层返回
```

### 7.2 流式扫描数据流（SSE）

```
Dashboard
  │
  │ POST /api/v1/scan/stream { source: "okx", rules: [...] }
  ▼
orchestrator → services/scanner → orchestrator (透传 SSE 流)
  │
  │ event: progress  { scanned: 5, total: 100, matched: 2, percent: 5 }
  │ event: matched   { symbol: "OKX:BTC/USDT", name: "BTC/USDT", evidence: {...} }
  │ event: complete  { matched: 12 }
  ▼
Dashboard 实时更新进度条
```

### 7.3 内部调用数据流（无 orchestrator）

```
自动化脚本 / cron
  │
  │ POST /scan { source: "okx", symbols: [...], rules: [...] }
  │ (无认证，直接调 scanner 服务)
  ▼
services/scanner (端口 3000) → strategy-runner → PgDataStore
```

---

## 8. 服务间通信契约

### 8.1 通信方式

| 方向 | 协议 | 说明 |
|------|------|------|
| `apps/` → `orchestrator` | HTTP (JSON) | 用户请求，携带 JWT |
| `orchestrator` → `services/` | HTTP (JSON) | 服务间调用（内部网络） |
| `services/` → `strategy-runner` | HTTP (JSON) | 规则执行（已有） |
| `services/` → `orchestrator` | HTTP (JSON) | 标的列表查询（已有） |

### 8.2 服务发现

当前阶段：**静态配置（环境变量 + 固定端口）**

```bash
# services/scanner 的环境变量
RUNNER_URL=http://strategy-runner:3001
ORCHESTRATOR_URL=http://orchestrator:4000

# orchestrator 的环境变量
SCANNER_URL=http://services-scanner:3000
PREMARKET_URL=http://services-premarket:3010
JOURNAL_URL=http://services-journal:3020
```

未来可升级到 Consul / K8s Service 发现，但当前不做过度设计。

---

## 9. 部署拓扑

### 9.1 开发环境（单机）

```
同一台机器，不同端口：
  orchestrator :4000
  scanner      :3000
  premarket    :3010
  journal      :3020
  trading      :3030
  strategy-runner :3001
  postgresql   :5432
```

### 9.2 生产环境（Docker / K8s）

```
                    Internet
                       │
                  ┌────┴────┐
                  │ Reverse │
                  │  Proxy   │
                  └────┬────┘
                       │
              ┌────────┴────────┐
              │  orchestrator   │
              │    (port 4000)   │
              └────────┬────────┘
                       │
         ┌─────────────┼─────────────┐
         │             │             │
    ┌────┴────┐  ┌────┴────┐  ┌────┴────┐
    │ scanner │  │premarket│  │ journal │ ...
    │:3000    │  │:3010    │  │:3020    │
    └────┬────┘  └─────────┘  └─────────┘
         │
    ┌────┴────┐
    │strategy │
    │-runner  │
    │:3001    │
    └────┬────┘
         │
    ┌────┴────┐
    │   PG    │
    │:5432    │
    └─────────┘
```

每个服务独立容器，通过 `docker-compose` 或 K8s Service 互通。可按需独立扩缩容（如 scanner 负载高 → 增加 scanner 副本数）。

---

## 10. 目录与包结构变更

### 10.1 当前结构

```
src/apps/scanner/
├── server/
│   ├── index.ts
│   ├── scanner-routes.ts
│   ├── scanner-all-routes.ts
│   ├── scanner-service.ts
│   ├── orchestrator-client.ts
│   ├── scanner-metadata-routes.ts
│   ├── types.ts
│   └── *.test.ts
├── package.json
├── tsconfig.json
└── tsup.config.ts
```

### 10.2 目标结构

```
src/
├── services/                        # 共享后端服务
│   ├── scanner/                     ← 从 apps/scanner/server 移入，代码不变
│   │   ├── server/
│   │   │   ├── index.ts             ← 端口改读取 SERVICE_PORT env
│   │   │   ├── scanner-routes.ts
│   │   │   ├── scanner-all-routes.ts
│   │   │   ├── scanner-service.ts
│   │   │   ├── orchestrator-client.ts
│   │   │   ├── scanner-metadata-routes.ts
│   │   │   ├── types.ts
│   │   │   └── *.test.ts
│   │   ├── package.json             ← @hon/edgeloop-service-scanner
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   │
│   ├── premarket-scoring/           ← 新建
│   │   ├── server/
│   │   │   ├── index.ts
│   │   │   ├── scoring-routes.ts
│   │   │   ├── scoring-service.ts
│   │   │   └── types.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   │
│   ├── trade-journal/               ← 新建（占位）
│   │   ├── server/
│   │   │   ├── index.ts
│   │   │   └── types.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── live-trading/                ← 新建（占位）
│       ├── server/
│       │   ├── index.ts
│       │   └── types.ts
│       ├── package.json
│       └── tsconfig.json
│
├── apps/                            # 市场专属 UI
│   ├── crypto/                      ← 新建
│   │   ├── web/                     ← React SPA
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── a-shares/                    ← 新建（占位）
│   │   ├── web/
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── dashboard/                   ← 保留，逐步迁移
│   │   └── ...
│   └── admin/                       ← 保留
│       └── ...
│
├── config/                          ← 新增
│   └── markets.json                 ← 市场配置
│
├── ai-orchestrator/                 ← 不变
├── strategy-signal/                 ← 不变
├── trading-engine/                  ← 不变
├── market-interface/                ← 不变
├── data-storage/                    ← 不变
└── shared/                          ← 不变
```

### 10.3 包名映射

```
@hon/edgeloop-scanner              →  @hon/edgeloop-service-scanner
@hon/edgeloop-service-premarket    →  新建
@hon/edgeloop-service-journal      →  新建
@hon/edgeloop-service-trading      →  新建
@hon/edgeloop-app-crypto           →  新建
@hon/edgeloop-app-a-shares         →  新建
```

> `@hon/edgeloop-scanner` 旧包名保留一个过渡期，下游引用逐步迁移。

---

## 11. 迁移计划

### Phase 1：创建 services/ 目录 + Scanner 迁移

| 步骤 | 内容 | 工作项 |
|------|------|--------|
| 1.1 | 创建 `src/services/` 顶层目录 | 新建目录，`pnpm-workspace.yaml` 注册 `src/services/*` |
| 1.2 | Scanner server 代码搬入 | `mv src/apps/scanner/server/ src/services/scanner/server/`，调整 `package.json` 包名和路径引用 |
| 1.3 | 调整 Scanner build | `tsup.config.ts` 输出路径、Dockerfile 路径 |
| 1.4 | 验证 Scanner 功能 | 运行测试，确认 `/scan` 端点正常工作 |
| 1.5 | 清理 `apps/scanner/` | 删除 `apps/scanner/server/`，保留 `apps/scanner/` 作为一个仅 `package.json` 的过渡别名包 |

### Phase 2：orchestrator 路由调整

| 步骤 | 内容 | 工作项 |
|------|------|--------|
| 2.1 | 配置化 scanner 路由 | orchestrator 从 `config/markets.json` 读取服务地址 |
| 2.2 | 调整 `SCANNER_URL` 默认值 | 从 `localhost:3000` 保持不变 |

### Phase 3：配置驱动

| 步骤 | 内容 | 工作项 |
|------|------|--------|
| 3.1 | 创建 `config/markets.json` | 包含 crypto、a-shares 初始配置 |
| 3.2 | Scanner 加载市场配置 | 读取 `defaultInterval`、`rules` 等配置项 |
| 3.3 | orchestrator 加载市场配置 | 根据配置决定路由注册 |

### Phase 4：新增服务

| 步骤 | 内容 | 工作项 |
|------|------|--------|
| 4.1 | Premarket Scoring 服务 | 实现评分逻辑 + API |
| 4.2 | Trade Journal 服务 | 交易记录查询 + 复盘 API |
| 4.3 | Live Trading 服务 | 连接 trading-engine 执行交易 |

### Phase 5：UI 重组

| 步骤 | 内容 | 工作项 |
|------|------|--------|
| 5.1 | 创建 `apps/crypto/web/` | Scanner UI 从 dashboard 移植到 crypto 市场 |
| 5.2 | 创建 `apps/a-shares/web/` | A 股版 Dashboard（占位） |
| 5.3 | 清理 `apps/dashboard/` | 逐步迁移，或保留为全市场概览 |

---

## 12. 设计决策记录

### D1. 共享服务层 vs 直接通过 orchestrator 内联

| 选项 | 评价 |
|------|------|
| **独立服务（选定）** | 每个服务独立进程、独立部署、独立扩缩容。增加少量延迟（内网 HTTP round-trip < 1ms），但换取部署弹性。 |
| orchestrator 内联 | 减少一跳延迟，但导致 orchestrator 膨胀为"大泥球"，各服务无法独立演进。 |

### D2. 通信协议

| 选项 | 评价 |
|------|------|
| **HTTP/JSON（选定）** | 与当前架构一致，零额外依赖。延迟可接受（内网）。 |
| gRPC | 更高效的序列化 + 强类型契约。但当前所有下游（strategy-runner）已是 HTTP，引入 gRPC 增加异构协议管理成本。 |

### D3. 服务间调用是否经过 orchestrator

| 选项 | 评价 |
|------|------|
| **用户请求经 orchestrator，内部请求直调 services（选定）** | orchestrator 仅对面向用户的请求做认证。内部系统（cron、交易机器人）直接调 services，减少不必要的跳转。 |
| 所有请求经 orchestrator | 统一，但增加内部请求的延迟和 orchestrator 的负载。 |

### D4. 配置驱动 vs 硬编码

| 选项 | 评价 |
|------|------|
| **配置驱动（选定）** | 新增市场 = 加一段 JSON，不改代码不部署。支持运行时不同视图。 |
| 硬编码 | 简单直接，但新增市场需要改代码 + PR + 部署。 |

### D5. 新服务采用单体包还是分包

| 选项 | 评价 |
|------|------|
| **每个服务一个独立包（选定）** | 符合当前 pnpm workspace 模式，每个服务有独立的 `package.json`、可独立 build、独立部署。 |
| 统一一个大包 | 减少包管理开销，但失去了独立部署和版本管理的能力。 |

---

## 13. 开放问题

| 问题 | 状态 | 需要决策 |
|------|------|---------|
| `apps/scanner/` 删除还是保留过渡别名？ | 待定 | 过渡期保留空壳包，稳定后删除 |
| 服务间的 trace_id 传递？ | 待定 | 当前 OpenTelemetry 已支持 HTTP header 传播，需确认实现 |
| 市场配置热重载？ | 待定 | Phase 1 不做，后续按需 |
| Dashboard 的 Scanner UI 何时迁移到 `apps/crypto/`？ | 待定 | 取决于前端资源优先级的安排 |
| Premarket Scoring 的具体评分维度？ | 待定 | 需产品设计确定 |

---

## 附录 A：术语对照

| 术语 | 说明 |
|------|------|
| **市场 (Market)** | 一个独立的交易生态，如数字货币、A 股、外汇、港股 |
| **数据源 (Source)** | 同一市场下的数据提供商，如 OKX、Binance（数字货币），TickFlow、通达信（A 股） |
| **共享服务 (Service)** | 市场无关的后端业务编排服务，被所有市场共用 |
| **编排层 (Orchestrator)** | 统一 API 入口，负责认证、路由、跨服务聚合 |

## 附录 B：参考文档

- [系统架构总览](./architecture-overview.md) — 当前 v7 架构
- [扫描器设计与实现规范](../services--scanner/spec.md) — Scanner 现有设计
- [PostgreSQL + TimescaleDB 迁移设计](./postgresql-timescaledb-migration.md) — 数据层设计
