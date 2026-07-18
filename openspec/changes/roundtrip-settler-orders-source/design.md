## Context

`/summary/write` 依赖 `round_trips` 表提供已结算回合。当前仅 3 条，用户确认本月远不止。

**已核实事实（2026-07-17 调查 + 评审深潜）**：

- `RoundTripSettler`（`src/services/trading/server/round-trip-settler.ts:62`）只读 `trade_fills`。
- `trade_fills` 由 `sync:fills` 经 OKX `/trade/fills` 填充。该接口**硬限 2~3 天留存、忽略 `begin` 参数**（实测：begin 设 30 天前也只返回 15 条，最早 7-14 12:30）。
- `trade_orders` 由 `sync:orders` 经 OKX `/trade/orders-history` 填充，**无此窗口限制**（实测 begin=30天前返回 93 单，最早 6-17）。
- `round_trips` 表**不在 `migrations/`**，由 trading 服务 bootstrap 运行时建表（`CREATE TABLE IF NOT EXISTS round_trips`，见 `dist/index.cjs`）。真实列：`entry_order_ids TEXT[] NOT NULL DEFAULT '{}'`、`exit_order_ids TEXT[] NOT NULL DEFAULT '{}'`、`trader_id UUID NOT NULL REFERENCES users(id)` 等。新增列须走 `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`（与现有 `pretrade_checks` 模式一致）。
- `get_fills` / `get_orders_history` 默认 `instType=SWAP`（`mod.rs:289/333`），非 Swap 成交静默漏拉。
- `get_fills` / `get_orders_history` 无翻页（`limit:100`），>100 单/窗口会截断（当前 93 < 100，未触发）。

## Goals / Non-Goals

**Goals:**
- `RoundTripSettler` 主数据源切到 `trade_orders`，使 `/summary/write` 覆盖全月 RoundTrip。
- `trade_fills` 继续增量拉取，仅作复盘细节，经 `fill_detail_ids` 关联。
- `round_trips` 新增 `fill_detail_ids text[]`。
- 修复 `instType` 默认 SWAP 盲区（主源切换后影响完整性）。

**Non-Goals:**
- 不修 `get_fills` / `get_orders_history` 无翻页问题（follow-up bug，当前未触发）。
- 不改动 Rust `okx.rs`（instType 循环在 TS 侧完成，避免重编译 trading-engine）。
- 不新建 migration 文件（`round_trips` 由服务自建，走 ALTER）。

## Decisions

### D1. Settler 数据源：`trade_orders` 替代 `trade_fills`

`trade_orders` 含聚合所需全部字段，映射：

| 用途 | trade_fills | trade_orders |
|------|-------------|--------------|
| 分组键 | instrument_id, pos_side | 同 |
| 方向 | side | 同 |
| 数量 | fill_qty | fill_sz |
| 价格 | fill_px | avg_px |
| 开仓时间 | fill_time | c_time |
| 平仓时间 | fill_time(末行) | u_time |
| 盈亏 | pnl | pnl（**仅平仓单有值，开仓单 null**） |
| 手续费 | fee | fill_fee |

改动点：
- `FillRow` → `OrderRow`（读 `trade_orders`）。
- SQL `FROM trade_fills` → `FROM trade_orders`，列名映射。
- 过滤 `fill_sz > 0`（未成交订单不配对）。
- net_pnl 沿用现有逻辑：优先 `pnl` 之和，否则回退 `卖出额 - 买入额 - 手续费`（字段换 `fill_sz`/`avg_px`/`fill_fee`）。

### D2. exit_time 稳定性

`u_time` 随部分成交变动。取该 `(instrument_id, pos_side)` 组内**最后一笔平仓（side=sell）订单的 `u_time`** 作为稳定 `exit_time`，避免幂等去重抖动（settler 按 `(instrument_id, side, exit_time)` 去重）。

### D3. `fill_detail_ids` 归属算法

settler 聚合出 RoundTrip（已知 `instrument_id`, `pos_side`, `entry_time`=首笔开仓 `c_time`, `exit_time`=末笔平仓 `u_time`）后：

```sql
SELECT trade_id FROM trade_fills
WHERE instrument_id = <rt.instrument_id>
  AND pos_side = <rt.pos_side>
  AND fill_time >= <entry_time>
  AND fill_time <= <exit_time>
```

收集 `trade_id` 数组写入 `fill_detail_ids`。
- 时间边界取 `trade_fills.fill_time`，闭区间。
- 锚定：元素为 `trade_fills.trade_id`（OKX 全局唯一），回联以 `(instrument_id, trade_id)` 为锚（非表级 PK）。
- 历史 RoundTrip 的 `fill_detail_ids` 天然 `{}`（OKX 窗口限制，可接受）。

### D4. `fill_detail_ids` 建表方式

trading 服务 bootstrap 建表代码（`index.ts`）追加：
```ts
await sql`ALTER TABLE round_trips ADD COLUMN IF NOT EXISTS fill_detail_ids TEXT[] NOT NULL DEFAULT '{}'`
```

### D5. `FILLS_LOOKBACK_MS` 语义修正

30 天 → **2 天**，加注"对 `/fills` 无效，仅语义标注，对齐 README"。避免 30/3/2 三方不一致误导。

### D6. instType 盲区修复（TS 侧）

`archive-service.ts` 的 `syncFills` / `syncOrders` 主动传全品类列表循环调用 `client.getFills` / `getOrdersHistory`：`['SWAP','SPOT','FUTURES','MARGIN','OPTION']`。`engine-client.ts` 的 `GetFillsParams` / `GetOrdersHistoryParams` 支持 `instType` 透传（已支持，调用方循环即可）。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| `trade_orders` 订单级汇总（非逐笔） | 配对用累计值足够；细节靠 `trade_fills` |
| `pnl` 开仓单 null | net_pnl 回退逻辑覆盖 |
| `exit_time` 抖动 | D2 稳定化 |
| `fill_detail_ids` 回联歧义 | D3 锚定说明 |
| `sync:orders` 无翻页（>100截断） | follow-up，当前未触发 |
| Rust 不改，instType 循环在 TS 侧增加请求数（5×） | OKX 速率余量充足；如需可后续下沉 Rust |
