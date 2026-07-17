# 交易数据归档——实现排期

> 源自 [ADR-005](../../../knowledge/decisions/ADR-005-local-trade-data-archive.md)。共 4 个 Phase，合计约 **4.75～6.25 小时**。

---

> **与 ADR-005 的关系**：本文是 [ADR-005](../../../knowledge/decisions/ADR-005-local-trade-data-archive.md) 的执行排期，所有架构决策以 ADR 为准。已落实的关键决策：① 同步服务置于 TS `sync-engine`，复用现有 `EngineClient`（gRPC→Rust `BrokerGateway`→OKX），**不新建 broker 层 trait**；② fills/orders 同步以**常驻定时任务为主**、页面触发为辅，保证 2 天窗口内必同步；③ 归档表迁移归属 `src/data-storage/sync-engine/migrations`（须在 `002-instruments.sql` 之后建表，因 `instrument_id` 引用其 FK）。

> **🟢 状态：全部 4 个 Phase 已实现并归档（截至 2026-07-16）**。各 Phase 对应归档变更见文末「实现状态」小节。Phase 3 原为「可选、可滞后」，现也已完成——前端已从实时 API 切到本地 PG 归档，并保留降级实时 API + 同步状态指示。

## Phase 0：补全解析管道（~35 min）

目标：让 `px`（委托价）、`category`（订单类别）、`lever`（杠杆）、`exchange` 透传到前端。

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 0.1 | proto `OrderHistoryInfo` 新增 4 个字段 | `src/trading-engine/core/proto/trading-engine.proto` | 10 min | — |
| 0.2 | Rust struct 同步新增 | `src/trading-engine/core/src/state/fills.rs` | 5 min | 0.1 |
| 0.3 | Rust parser 解析新增字段 | `src/trading-engine/core/src/broker/okx.rs` | 10 min | 0.2 |
| 0.4 | TS 类型同步新增 | `src/services/live-trading/server/types.ts` | 5 min | 0.3 |
| 0.5 | 前端 TradingHistoryPage 展示新增字段（委托价列、撤单原因列） | `TradingHistoryPage.tsx` | 10 min | 0.4 |

**产出**：前端历史记录页面可以看到委托价 `px`、订单类别、杠杆。纯机械扩展，不涉及逻辑变更。

---

## Phase 1：数据库建表（~30 min）

目标：PG 中创建 3 张归档表。

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 1.1 | 编写 `trade_fills` 建表 SQL（`instrument_id UUID FK → instruments(id)`，`UNIQUE (instrument_id, trade_id)`） | `src/data-storage/sync-engine/migrations/003-add-trade-archive.sql` | 10 min | — |
| 1.2 | 编写 `trade_orders` 建表 SQL（`instrument_id UUID FK → instruments(id)`，`UNIQUE (instrument_id, order_id)`） | 同上 | 10 min | — |
| 1.3 | 编写 `trade_position_snapshots` 建表 SQL（可选，`instrument_id UUID FK → instruments(id)`） | 同上 | 5 min | — |
| 1.4 | 集成到 `sync-engine` 现有 migration 流程并运行（须在 `002-instruments` 之后） | 运行迁移 | 5 min | 1.1-1.3 |

**产出**：PG 中 3 张空表就绪，`trade_orders` / `trade_fills` 以 `instrument_id` 外键（`UNIQUE(instrument_id, ...)`）保证幂等与跨平台隔离（须在 `002-instruments` 之后建表）。

---

## Phase 2：同步服务——API 调用 + PG 写入（2.75～3.75 h）

核心工作。建立从 OKX API → PG 的同步链路。

### 2A：同步适配器接口（~30 min）

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 2A.1 | 在 `sync-engine` 新增 archive 模块（**自有 gRPC 客户端**）：**不 import `services/live-trading`**（data-storage 为下层，违反 §5 静态依赖规则会被 arch-guardian 拦截）；改为复用 `trading-engine/core/proto/trading-engine.proto` 契约、**参考** `EngineClient` 实现**自有客户端**，运行时 gRPC 调 Rust `trading-engine` 的 `get_fills` / `get_orders_history`。**不新建 broker 层 trait**（已有 `BrokerGateway` 抽象） | `src/data-storage/sync-engine/src/archive/` | 15 min | 1.4 |
| 2A.2 | 实现 `ArchiveService`：① 写入前将 OKX `instId`（`PUMP-USDT-SWAP`）解析为 `(symbol, instrument_type)`（如 `PUMP-USDT` + `perpetual`）；② 查 `instruments` 得 UUID `id`，**查不到则按 `(exchange, symbol)` 幂等 upsert 一条最小 `instruments` 行**（`instrument_type` 按解析、`market_type`=`crypto`、`exchange`=`OKX`），再取 `id`——保证 FK 永不悬空；③ 封装「取数→解析标的→映射 PG 行→幂等写入」；PG 连接复用 `sync-engine` 现有 writer | 同上 | 15 min | 2A.1 |

### 2B：fills 同步（~60 min）

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 2B.1 | 实现 `syncFills`：经 sync-engine **自有 gRPC 客户端** `getFills()`（见 2A.1）拉取最近 2 天成交，解析 `instId`→`instruments.id`，映射为 `trade_fills` 行（含 `instrument_id` 外键） | `ArchiveService` | 30 min | 2A.2 |
| 2B.2 | 幂等 upsert（`ON CONFLICT (instrument_id, trade_id) DO NOTHING`） | 同上 | 10 min | 2B.1 |
| 2B.3 | 测试：模拟 OKX 响应，验证 upsert 幂等性 | 新增测试文件 | 20 min | 2B.2 |

### 2C：orders 同步（~60 min）

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 2C.1 | 实现 `syncOrders`：经 sync-engine **自有 gRPC 客户端** `getOrdersHistory()`（见 2A.1）每日全量拉取，解析 `instId`→`instruments.id`，映射为 `trade_orders` 行（含 `instrument_id` 外键） | `ArchiveService` | 30 min | 2A.2 |
| 2C.2 | 幂等 upsert（`ON CONFLICT (instrument_id, order_id) DO UPDATE` 更新状态） | 同上 | 10 min | 2C.1 |
| 2C.3 | 测试 | 新增测试文件 | 20 min | 2C.2 |

### 2D：同步触发机制（~45 min）

> **主路径 = 常驻定时任务**（满足 ADR「2 天窗口内必同步」的核心约束）；页面触发仅作 best-effort 补充。

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 2D.1 | 常驻同步（主）：`sync-engine` CLI 提供 `sync:fills` / `sync:orders` 命令，由 cron 每小时（fills）/ 每日（orders）触发 | `src/data-storage/sync-engine/src/cli.ts` | 20 min | 2A.2 |
| 2D.2 | 页面触发（补充）：访问历史/台账页面时 best-effort 触发一次 | `TradingHistoryPage.tsx` / `TradingLedgerPage.tsx` | 10 min | 2B.2 |
| 2D.3 | 同 session 去重（`useRef` / `sessionStorage` 标记，避免重复触发） | 同上 | 5 min | 2D.2 |
| 2D.4 | OKX API 频率限制保护（累计请求计数，超限退避） | `ArchiveService` | 10 min | 2B.2 |

**产出**：用户访问页面时自动同步 fills，填满 PG 归档表。

---

## Phase 3：前端切数据源（✅ 已完成，1～2 h）

目标：前端从"实时查 API"改为"读本地 PG + 后台同步"，解决页面加载延迟问题。

> **冷启动/降级**：PG 尚无数据或缺失最近窗口时，页面应回退到 `EngineClient` 实时 API 并展示「同步中」状态，避免首次打开空白。

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 3.1 | 新增 `GET /api/archive/fills` 和 `GET /api/archive/orders`（读 PG） | `live-trading-routes.ts` | 30 min | 2A.2 |
| 3.2 | `TradingLedgerPage` 从 `/api/trade/fills` 切到 `/api/archive/fills` | `TradingLedgerPage.tsx` | 20 min | 3.1 |
| 3.3 | `TradingHistoryPage` 从 `/api/trade/orders-history` 切到 `/api/archive/orders` | `TradingHistoryPage.tsx` | 20 min | 3.1 |
| 3.4 | 去掉前端 `fillSums` 实时 fills 聚合（现在 PG 已存好） | `TradingHistoryPage.tsx` | 10 min | 3.3 |
| 3.5 | 实现降级：PG 缺数据时回退 `EngineClient` 实时 API + 展示同步状态 | `TradingLedgerPage.tsx` / `TradingHistoryPage.tsx` | 15 min | 3.2, 3.3 |

**产出**：前端页面从 PG 读数据，页面加载不再依赖 OKX API 实时响应。

---

## 依赖路线图

```
Phase 0 (补字段)
    │
    ▼
Phase 1 (建表)
    │
    ▼
Phase 2A (适配器接口)
    │
    ┌──────────────┐
    ▼              ▼
Phase 2B        Phase 2C
(fills 同步)    (orders 同步)
    │              │
    └──────┬───────┘
           ▼
      Phase 2D (触发机制)
           │
           ▼
      Phase 3 (前端切数据源)
```

## 总计

| Phase | 时间 | 产出 |
|-------|------|------|
| Phase 0 | 35 min | 前端能看到委托价、撤单原因、杠杆 |
| Phase 1 | 30 min | PG 表就绪 |
| Phase 2 | 2.75～3.75 h | fills + orders 自动同步到 PG（含常驻调度） |
| Phase 3 | 1～2 h（可选） | 前端直接读 PG，不再依赖 OKX 实时 API |
| **合计** | **4.75～6.25 h** | 完整交易数据归档链路 |

**建议启动顺序**：Phase 0 → Phase 1 → Phase 2A → Phase 2B（fills 先跑，因为 2 天过期窗口），Phase 2C（orders 次日跑也不丢数据），Phase 3 可滞后。

---

## 实现状态（截至 2026-07-16）

ADR-005 的全部 Phase 已实现并归档。各 Phase 对应归档变更：

| Phase | 范围 | 归档变更 | 状态 |
|-------|------|---------|------|
| Phase 0 | 解析管道透传（`px`/`category`/`lever`/`exchange`） | `2026-07-16-trade-data-archive-phase0` | ✅ 完成 |
| Phase 1 | PG 建表 | `2026-07-16-trade-archive-phase1-db` | ✅ 完成 |
| Phase 2A | 同步适配器接口（自有 gRPC 客户端） | `2026-07-16-trade-archive-sync-adapter` | ✅ 完成 |
| Phase 2B | fills 同步 | `2026-07-16-trade-archive-fills-sync` | ✅ 完成 |
| Phase 2C | orders 同步 | `2026-07-16-trade-archive-orders-sync` | ✅ 完成 |
| Phase 2D | 同步触发机制 | `2026-07-16-trade-archive-sync-trigger` | ✅ 完成 |
| Phase 3 | 前端切数据源（读 PG + 降级实时 API） | `2026-07-16-trade-data-archive-phase3` | ✅ 完成 |

**关键交付**：
- `live-trading-routes.ts`：`GET /api/archive/fills` 与 `GET /api/archive/orders`（读 PG）
- `TradingLedgerPage` / `TradingHistoryPage`：切到归档路由；PG 缺数据降级 `EngineClient` 实时 API + 「同步中」状态（`syncing` 降级成功后复位）
- 归档路由异常隔离降级，不污染主链路（见 `lesson-038`）

> 后续可选扩展（不在本排期内）：持仓轨迹（`trade_position_snapshots` 表已建）、逐日盈亏、自定义复盘指标。
