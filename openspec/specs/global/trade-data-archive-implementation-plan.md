# 交易数据归档——实现排期

> 源自 [ADR-005](../../../knowledge/decisions/ADR-005-local-trade-data-archive.md)。共 4 个 Phase，合计约 **4.5～6 小时**。

---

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
| 1.1 | 编写 `trade_fills` 建表 SQL | `migrations/XXX-add-trade-archive.sql` | 10 min | — |
| 1.2 | 编写 `trade_orders` 建表 SQL | 同上 | 10 min | — |
| 1.3 | 编写 `trade_position_snapshots` 建表 SQL（可选） | 同上 | 5 min | — |
| 1.4 | 初始化或集成到现有 migration 流程 | 运行迁移 | 5 min | 1.1-1.3 |

**产出**：PG 中 3 张空表就绪，`trade_orders` 有 `UNIQUE(exchange, order_id)` 幂等约束。

---

## Phase 2：同步服务——API 调用 + PG 写入（2.5～3.5 h）

核心工作。建立从 OKX API → PG 的同步链路。

### 2A：同步适配器接口（~30 min）

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 2A.1 | 定义 `TradeDataArchive` trait（`syncFills` / `syncOrders` 方法） | 新增（`sync-engine` 或 `live-trading` 下） | 15 min | 1.4 |
| 2A.2 | 定义 `OkxTradeArchive` 结构体，接受 `OkxBroker` 和 PG 连接 | 同上 | 15 min | 2A.1 |

### 2B：fills 同步（~60 min）

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 2B.1 | 实现 `syncFills`：调用 `get_fills`，将 `FillInfo` 映射为 `trade_fills` 行 | `OkxTradeArchive` | 30 min | 2A.2 |
| 2B.2 | 幂等 upsert（`ON CONFLICT (trade_id) DO NOTHING`） | 同上 | 10 min | 2B.1 |
| 2B.3 | 测试：模拟 OKX 响应，验证 upsert 幂等性 | 新增测试文件 | 20 min | 2B.2 |

### 2C：orders 同步（~60 min）

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 2C.1 | 实现 `syncOrders`：调用 `get_orders_history`，映射为 `trade_orders` 行 | `OkxTradeArchive` | 30 min | 2A.2 |
| 2C.2 | 幂等 upsert（`ON CONFLICT (exchange, order_id) DO UPDATE` 更新状态） | 同上 | 10 min | 2C.1 |
| 2C.3 | 测试 | 新增测试文件 | 20 min | 2C.2 |

### 2D：同步触发机制（~30 min）

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 2D.1 | 用户访问历史记录页面时触发 fills 同步 | `TradingHistoryPage.tsx` / `TradingLedgerPage.tsx` | 15 min | 2B.2 |
| 2D.2 | 限制同一次 session 避免重复触发 | 加 `useRef` 或 `sessionStorage` 标记 | 5 min | 2D.1 |
| 2D.3 | OKX API 频率限制保护（累计请求计数，超限退避） | `OkxTradeArchive` | 10 min | 2B.2 |

**产出**：用户访问页面时自动同步 fills，填满 PG 归档表。

---

## Phase 3：前端切数据源（可选，可滞后，1～2 h）

目标：前端从"实时查 API"改为"读本地 PG + 后台同步"，解决页面加载延迟问题。

| # | 任务 | 文件 | 时间 | 前置 |
|---|------|------|------|------|
| 3.1 | 新增 `GET /api/archive/fills` 和 `GET /api/archive/orders`（读 PG） | `live-trading-routes.ts` | 30 min | 2A.2 |
| 3.2 | `TradingLedgerPage` 从 `/api/trade/fills` 切到 `/api/archive/fills` | `TradingLedgerPage.tsx` | 20 min | 3.1 |
| 3.3 | `TradingHistoryPage` 从 `/api/trade/orders-history` 切到 `/api/archive/orders` | `TradingHistoryPage.tsx` | 20 min | 3.1 |
| 3.4 | 去掉前端 `fillSums` 实时 fills 聚合（现在 PG 已存好） | `TradingHistoryPage.tsx` | 10 min | 3.3 |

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
| Phase 2 | 2.5～3.5 h | fills + orders 自动同步到 PG |
| Phase 3 | 1～2 h（可选） | 前端直接读 PG，不再依赖 OKX 实时 API |
| **合计** | **4.5～6 h** | 完整交易数据归档链路 |

**建议启动顺序**：Phase 0 → Phase 1 → Phase 2A → Phase 2B（fills 先跑，因为 2 天过期窗口），Phase 2C（orders 次日跑也不丢数据），Phase 3 可滞后。
