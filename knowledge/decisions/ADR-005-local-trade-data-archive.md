# ADR-005：本地交易数据归档——解决 OKX API 数据不可靠问题

> **状态**：已接受（全部 4 个 Phase 已落地，2026-07-16） | **日期**：2026-07-15 | **决策者**：CTO | **相关 ADR**：ADR-004 | **相关文档**：[交易台账 UI](../../openspec/changes/add-trading-journal-pages/specs/apps--crypto--trading-journal--ledger.md)、[历史交易记录 UI](../../openspec/changes/add-trading-journal-pages/specs/apps--crypto--trading-journal--history.md)

---

> **实现排期**：本 ADR 的执行计划见 [trade-data-archive-implementation-plan.md](../../openspec/specs/global/trade-data-archive-implementation-plan.md)（架构决策以本文为准，排期依此落实）。

## 背景

### 数据矛盾（本次发现）

在实现交易台账和历史记录页面时，发现 OKX 两个 API 对同一订单返回不同的成交数量：

| 数据源 | 订单 `3742319855141838848` | 特性 |
|--------|---------------------------|------|
| `orders-history` API | `fillSz=64` | 订单状态变为 `filled` 时刻的快照值，**之后永不更新** |
| `fills` API | 6 笔成交合计 `fillQty=99` | 按成交明细逐条返回，是真实累计值 |
| OKX Web 客户端 | 显示 99 | 与 `fills` API 一致 |

核心问题：**`orders-history` 的 `fillSz` 不是最终成交数量，而是一个不可靠的快照。**

### OKX API 数据保留策略

通过实测验证：

| API | 保留窗口 | 是否可恢复历史数据 |
|-----|---------|------------------|
| `fills`（成交明细） | **约 2 天** | ❌ 过期后永远丢失 |
| `orders-history`（历史订单） | 完整（至少全月） | ⚠️ 但 `fillSz` 可能是快照值 |
| `positions`（持仓） | 实时 | ❌ 无历史持仓轨迹 |

这意味着：如果 fills 数据没有在 2 天内被同步到本地，该订单的真实成交细节将**永久丢失**，后续只能用 `orders-history` 的不可靠快照值进行分析。

### 当前解析管道缺失的字段

通过对比 OKX 原始响应与当前 Rust→proto→TS 链路的输出，发现以下字段被丢弃：

| 缺失字段 | 存在场景 | 用途 |
|---------|---------|------|
| `px`（委托价） | 已撤销的限价单 | 分析撤单时的价格是否合理、滑点计算 |
| `category`（订单类别） | 全部订单 | 区分 `normal` / `full_liquidation` / `partial_liquidation`，判断撤单原因 |
| `lever`（杠杆） | 全部订单 | 复盘中还原风险敞口 |
| `amendResult`（修改结果） | 被修改过的订单 | 了解订单修改是否成功 |
| `accFillSz`（累计成交） | 部分成交订单 | 与 `fillSz` 交叉验证 |

修复方式：在 proto、Rust `OrderHistoryInfo` struct、TS 类型三处同步添加字段。这是机械扩展，不涉及逻辑变更。

### 业务驱动：交易复盘与分析优化

交易数据归档的最终目标是对交易进行分析和复盘，以优化交易系统和交易行为。典型复盘问题包括：

| 复盘问题 | 需要的数据 | 当前是否满足 |
|---------|----------|------------|
| 这笔订单的实际成交价格 vs 预期价格？滑点多少？ | `fills.fillPx` vs 下单时盘口 | ❌ fills 过期丢失 |
| 成交被拆分成几笔？时间分布如何？ | `fills.tradeId` 数量 + `fills.fillTime` | ❌ 同上 |
| 手续费逐笔明细？总费用真实值？ | `fills.fee` 逐笔 | ❌ `orders-history.fillFee` 也是快照 |
| 这个品种的流动性是否存在不足？ | 多次订单的 `fillSz` vs `sz` 比率 | ⚠️ 当前只能看快照值 |
| 我的交易行为模式？（大单拆分/止损执行速度/频繁撤单） | 全量订单 + 全量 fills | ❌ 数据不完整 |
| AI 分析：优化策略参数或入场时机 | 干净、完整的历史数据集 | ❌ 无法信任 |

## 决策

**将 `fills`（成交明细）和 `orders-history`（历史订单，含已撤销订单）全量同步到本地 PostgreSQL**，实现：

1. **`fills`** — 高频增量同步（每次查询即写入），解决 2 天过期窗口问题
2. **`orders-history`** — 定期全量同步，作为冗余补充和交叉验证。**含所有状态**（filled / canceled / live），已撤销订单的委托价、订单类别、杠杆等字段一并保留
3. **`positions`（持仓）** — 可选同步，用于还原持仓轨迹

## 数据模型

### `trade_fills` — 成交明细表

```sql
CREATE TABLE trade_fills (
    id          BIGSERIAL PRIMARY KEY,
    -- 订单和成交标识
    order_id        TEXT NOT NULL,         -- OKX 订单 ID
    instrument_id   UUID NOT NULL REFERENCES instruments(id),  -- 标的（FK → instruments.id，统一真相源）
    trade_id        TEXT NOT NULL,         -- OKX 成交 ID（唯一）
    side        TEXT NOT NULL,        -- buy / sell
    pos_side    TEXT,                 -- long / short（方向）
    
    -- 成交详情
    fill_px     DECIMAL NOT NULL,     -- 成交价格
    fill_qty    DECIMAL NOT NULL,     -- 成交数量
    fill_time   TIMESTAMPTZ NOT NULL, -- 成交时间
    
    -- 费用和盈亏
    fee         DECIMAL NOT NULL,     -- 手续费（逐笔）
    fee_ccy     TEXT NOT NULL,        -- 手续费币种
    pnl         DECIMAL,             -- 盈亏（平仓方向）
    
    -- 元数据
    synced_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),  -- 同步时间
    raw_json    JSONB,               -- OKX 原始响应（完整保留）

    UNIQUE (instrument_id, trade_id)
);

-- 用于按订单聚合查询
CREATE INDEX idx_trade_fills_order_id ON trade_fills (order_id);
-- 用于按时间范围查询（复盘场景）
CREATE INDEX idx_trade_fills_time ON trade_fills (fill_time DESC);
```

### `trade_orders` — 历史订单表（含全部状态）

```sql
CREATE TABLE trade_orders (
    id              BIGSERIAL PRIMARY KEY,
    -- 订单标识
    order_id        TEXT NOT NULL,         -- 平台订单 ID
    instrument_id   UUID NOT NULL REFERENCES instruments(id),  -- 标的（FK → instruments.id）
    side            TEXT NOT NULL,         -- buy / sell
    pos_side        TEXT,                 -- long / short（方向）
    order_type      TEXT NOT NULL,         -- market / limit / post_only / fok / ioc
    
    -- 数量和价格
    sz              DECIMAL NOT NULL,      -- 委托数量
    px              DECIMAL,              -- 委托价格（很重要，当前未解析！）
    fill_sz         DECIMAL NOT NULL,      -- 成交数量（快照值）
    avg_px          DECIMAL,              -- 成交均价
    
    -- 状态和时间
    state           TEXT NOT NULL,         -- filled / canceled / live / partially_filled
    category        TEXT,                 -- 订单类别：normal / full_liquidation / partial_liquidation（区分撤单原因）
    c_time          TIMESTAMPTZ NOT NULL,  -- 创建时间
    u_time          TIMESTAMPTZ,          -- 更新时间
    
    -- 费用和盈亏
    pnl             DECIMAL,
    fill_fee        DECIMAL,
    fill_fee_ccy    TEXT,
    
    -- 杠杆和衍生信息
    lever           INTEGER,              -- 杠杆倍数
    
    -- 元数据
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    raw_json        JSONB,               -- 保留平台原始响应（跨平台差异字段放这里）

    UNIQUE (instrument_id, order_id)
);

CREATE INDEX idx_trade_orders_time ON trade_orders (c_time DESC);
CREATE INDEX idx_trade_orders_instrument_id ON trade_orders (instrument_id);
CREATE INDEX idx_trade_orders_state ON trade_orders (state);
```

### `trade_position_snapshots` — 持仓快照表（可选，后续扩展）

```sql
CREATE TABLE trade_position_snapshots (
    id          BIGSERIAL PRIMARY KEY,
    instrument_id   UUID NOT NULL REFERENCES instruments(id),  -- 标的（FK → instruments.id）
    pos_side    TEXT NOT NULL,
    qty         DECIMAL NOT NULL,
    avg_px      DECIMAL,
    unrealized_pnl DECIMAL,
    snapshot_at TIMESTAMPTZ NOT NULL,
    synced_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_position_snapshots_time ON trade_position_snapshots (snapshot_at DESC);
```

### 关键设计说明

| 设计点 | 理由 |
|--------|------|
| **原始数据和聚合数据分离** | `fills` 是原始粒度、不可恢复；`orders` 是订单级快照、可补充。两者独立存储，复盘时按需关联 |
| **`raw_json` 字段** | API 响应中可能有我们当前未解析的字段，保留原始 JSON 允许未来扩展查询而无需重新同步 |
| **`UNIQUE (instrument_id, order_id)`** | 幂等同步；跨平台隔离由 `instruments` 表保证（`instrument_id` 已蕴含 exchange） |
| **`trade_fills` 的 `(instrument_id, trade_id)` 唯一** | 与 orders 一致：`instrument_id` 已蕴含 exchange，避免跨所 trade_id 冲突 |
| **`instrument_id` 外键引用 `instruments`** | 标的统一真相源（见 `002-instruments.sql`）；`exchange` / `symbol` 等维度经 `JOIN instruments` 获取，不再冗余存储 |
| **`px`、`category`、`lever` 等独立建字段** | 跨平台共有的核心字段独立存储，差异字段走 `raw_json` |

## 跨平台适配设计

### 设计原则

项目已有 `BrokerGateway` trait（`OkxBroker` 实现），订单记录 API 的设计遵循相同的 **adapter 模式**：

```
┌─────────────────────────────┐
│   上层：业务逻辑 / AI 复盘    │  ← 不感知具体平台
│   统一数据模型 (PG 表结构)     │
├─────────────────────────────┤
│   中层：adapter（桥接层）      │  ← 每个平台一个实现
│   OKX adapter                │
│   Binance adapter (未来)     │
│   券商 adapter (未来)         │
├─────────────────────────────┤
│   底层：平台原始 API           │  ← 各平台差异在此消化
│   REST / WebSocket            │
└─────────────────────────────┘
```

### 适配原则

| 层 | 职责 | 示例 |
|----|------|------|
| **PG 表结构** | 跨平台公共字段独立列 | `side` → buy/sell（统一归一化） |
| **`raw_json`** | 各平台私有字段存 JSONB | OKX 的 `posSide`、Binance 的 `icebergQty` |
| **adapter** | 统一查询接口，内部做协议转换 | `getOrdersHistory(params)` → 各平台各自实现 |

### 跨平台注意点

各平台的订单数据存在差异，adapter 层需要处理：

| 差异点 | OKX | Binance | 处理方式 |
|--------|-----|---------|---------|
| 订单方向 | `side` + `posSide` | `side`（买卖双向） | PG 统一用 `side` + `posSide`，Binance 侧 `posSide` 填 `null` |
| 订单类型 | `market` / `limit` / `post_only` / `fok` / `ioc` | `MARKET` / `LIMIT` / `STOP_LOSS` / ... | 统一归一化枚举 |
| 成交明细 | `fills` 端点 | `myTrades` 端点 | adapter 内部映射，上层无感知 |
| 撤单原因 | `category` 字段 | 无独立字段 | 各自放 `raw_json` |

这种设计已经在 `BrokerGateway` trait 中实践（[broker-gateway-architecture.md](../../openspec/specs/global/broker-gateway-architecture.md)），订单归档是同一模式的自然延伸。

## 同步策略

### fills（高频，增量）

```
触发时机：常驻定时任务（每小时，主路径，保证 2 天窗口内必同步）+ 用户访问页面时 best-effort 触发（补充）
策略：    upsert（ON CONFLICT (instrument_id, trade_id) DO NOTHING），按 (instrument_id, trade_id) 幂等写入
拉取窗口：每次至少拉取最近 2 天，覆盖 OKX fills 的 2 天过期窗口
保留策略：永久保留
```

### orders-history（低频，全量）

```
触发时机：常驻定时任务（每日一次，主路径）+ 用户访问页面时 best-effort 触发（补充）
策略：    每日全量同步（覆盖 filled / canceled / live 等所有状态），已存在行按 (instrument_id, order_id) 更新状态与字段
拉取窗口：全量；增量由 upsert 自然去重
保留策略：永久保留
```

## 备选方案

| 方案 | 优势 | 劣势 |
|------|------|------|
| **PostgreSQL（采用）** | 项目已有 PG 基础设施（ADR-004），无需新增 DB。完整 ACID、JOIN 支持，便于复盘查询 | — |
| 本地 SQLite/JSON 文件 | 零依赖、实现简单 | 无法做复杂分析查询，多进程冲突（重复 ADR-004 问题），数据膨胀后查询慢 |
| 仅缓存 fills（不过期） | 改动最小 | 没有 orders 冗余验证，数据不完整 |
| DuckDB | 列式分析性能好 | ADR-004 已废弃。多进程冲突问题仍在，且与项目当前 PG 方向冲突 |

## 影响范围

| 模块 | 变更 |
|------|------|
| `src/trading-engine/core/proto/` | proto `OrderHistoryInfo` 新增 `px`、`category`、`lever`、`exchange` 字段 |
| `src/trading-engine/core/src/state/fills.rs` | Rust `OrderHistoryInfo` struct 同步新增 |
| `src/trading-engine/core/src/broker/okx.rs` | Rust `get_orders_history` 解析新增字段 |
| `src/services/live-trading/server/types.ts` | TS 类型同步新增 |
| `src/services/live-trading/` | 维持现有 REST 代理（`/api/trade/fills`、`/api/trade/orders-history`）；**同步落库不反向 import 它**，由 sync-engine 自有 gRPC 客户端（见下）调引擎 |
| `src/data-storage/sync-engine/` | **同步服务主归属**：新增 archive 模块 + **自有 gRPC 客户端**（复用 `trading-engine.proto`、参考 `EngineClient`、不 import `services/live-trading`），封装「取数→解析标的→幂等写入 PG」；复用现有 writer 与 migrations |
| `src/apps/crypto/web/` | 页面数据源可从 API 查询改为 PG 查询（延迟优化） |
| 数据库迁移 | `src/data-storage/sync-engine/migrations/003-add-trade-archive.sql`（须在 `002-instruments.sql` 之后，因引用其 FK） |

## 相关领域

- [交易数据](../INDEX.md#领域—交易数据-trading-data)（待创建）
- [数据管道](../INDEX.md#领域数据管道-data-pipeline)
- [订单记录 API 设计](../../openspec/specs/global/broker-gateway-architecture.md)
- [实现排期](../../openspec/specs/global/trade-data-archive-implementation-plan.md)（本 ADR 的执行计划）

## 后果

### 正面

- ✅ 成交明细永久保留，跨 2 天窗口限制
- ✅ 逐笔成交数据可用于滑点分析、流动性评估、交易行为模式分析
- ✅ `fills` + `orders` 可交叉验证，修复 `orders-history` 快照值不可靠问题
- ✅ 为 AI 复盘提供完整、可信的历史数据集
- ✅ 后续可扩展（持仓轨迹、逐日盈亏、自定义复盘指标）

### 负面

- ⚠️ 新增数据库表，需维护同步逻辑
- ⚠️ 需要设计同步时机（用户触发 vs 后台定时任务）——页面加载时同步会增加延迟
- ⚠️ `fills` 数据量随交易频率增长需关注（但分页查询 + PG 索引可应付）
- ⚠️ OKX API 可能有调用频率限制，同步策略需加背压控制

---

## 状态说明

| 状态 | 含义 |
|------|------|
| 提案 | 决策已提出，正在讨论 |
| **已接受** | 决策已通过，正在执行 |
| 已废弃 | 决策已被推翻或不再适用 |
| 已取代 | 被另一个 ADR 取代 |

---

## 实现状态（截至 2026-07-16）

ADR-005 的全部 4 个 Phase 均已实现并归档至 `openspec/changes/archive/`：

| Phase | 范围 | 归档变更 | 状态 |
|-------|------|---------|------|
| Phase 0 | 解析管道透传（`px`/`category`/`lever`/`exchange`） | `2026-07-16-trade-data-archive-phase0` | ✅ 完成 |
| Phase 1 | PG 建表（`trade_fills` / `trade_orders` / `trade_position_snapshots`） | `2026-07-16-trade-archive-phase1-db` | ✅ 完成 |
| Phase 2A | 同步适配器接口（sync-engine 自有 gRPC 客户端） | `2026-07-16-trade-archive-sync-adapter` | ✅ 完成 |
| Phase 2B | fills 同步（2 天窗口） | `2026-07-16-trade-archive-fills-sync` | ✅ 完成 |
| Phase 2C | orders 同步（每日全量） | `2026-07-16-trade-archive-orders-sync` | ✅ 完成 |
| Phase 2D | 同步触发机制（常驻 cron + 页面 best-effort + 频率保护） | `2026-07-16-trade-archive-sync-trigger` | ✅ 完成 |
| Phase 3 | 前端切数据源（读 PG + 降级实时 API + 同步状态指示） | `2026-07-16-trade-data-archive-phase3` | ✅ 完成 |

**关键交付**：
- `src/services/live-trading/server/live-trading-routes.ts` 提供 `GET /api/archive/fills` 与 `GET /api/archive/orders`（读 PG）
- `TradingLedgerPage` / `TradingHistoryPage` 已从实时 API 切到归档路由；PG 缺数据时降级 `EngineClient` 实时 API 并展示「同步中」状态（`syncing` 在降级成功后复位，见 Phase 3 code-review 修复）
- 归档路由异常时隔离降级，不污染主链路（见 `lesson-038`）

> 本 ADR 的架构决策已完全落地，后续仅需按需扩展（持仓轨迹、逐日盈亏等可选能力）。
