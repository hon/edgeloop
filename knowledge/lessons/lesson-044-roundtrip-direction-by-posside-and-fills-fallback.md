---
title: RoundTrip 方向按 pos_side 判定 + fills 缺失须回落 fill_sz（非 0）
topic: roundtrip-direction-and-fills-fallback
related_skills: [cto-orchestrate, knowledge-curator]
gotcha: settleOneRoundTrip 不得写死 side==='buy' 开仓——short 是 sell 开空 / buy 平空；且 fills LEFT JOIN 无匹配时须回落 trade_orders.fill_sz 本身，回落 0 会令窗口外旧单整组丢失
domain: 交易域
date: 2026-07-19
---

# lesson-044：RoundTrip 方向按 pos_side 判定 + fills 缺失须回落 fill_sz（非 0）

## 上下文

edgeloop 的 `round-trip-settler` 按 `(instrument_id, pos_side)` 分组、以 `trade_fills` 权威成交量维护净持仓游标，归零切分出一个 RoundTrip（同一标的同方向从开仓到全部平仓归零 = 一个 RoundTrip，是交易逻辑语义，非偏好）。

用户报告两个症状：
1. short 组（BTC/SOL/PUMP）`net_pnl=0` 且 `entry_time > exit_time`（时间倒挂）
2. 清表重算后 4~6 月老单（XRP/BNB/GRASS 等）整组消失

## 问题

**问题一（BUG-010）**：`settleOneRoundTrip` 写死 `entryOrders = side==='buy'`、`exitOrders = side==='sell'`，仅对 `pos_side='long'` 正确。`short` 相反（sell 开空 / buy 平空）→ entry/exit 颠倒，`net_pnl` 误取写死的 sell 单（`pnl` 恒为 0，真实盈亏在 buy 平仓单上）→ 走 `closeNotional - openNotional - fees` 回退公式仍得 0；`entry_time`/`exit_time` 也跟随写反的方向取错。

**问题二（BUG-009 修复的回归）**：BUG-009 修复时 `runOnce` 用 `LEFT JOIN trade_fills` 取权威成交量，但兜底写了 `COALESCE(f.real_fill, 0)`。OKX `trade_fills` 有窗口限制（早期单现拉不到），无匹配时净持仓算成 0 → 整组误判未归零 → **清表重算丢旧单**。

## 根因

- 交易所 `pos_side` 决定开平仓方向，结算逻辑必须按 `pos_side` 推导，不能假设永远是 long。
- 权威成交量（trade_fills）与兜底数据源（trade_orders.fill_sz）是两个层级：有明细用明细，无明细必须回落**订单层 fill_sz 本身**（旧算法数据源），回落 0 等于"视为未成交"，破坏了本应归零的组。

## 方案

`settleOneRoundTrip` 按 `posSide` 推导 `openSide`/`closeSide`：

```typescript
const openSide  = posSide === 'long' ? 'buy'  : 'sell'
const closeSide = posSide === 'long' ? 'sell' : 'buy'
const entryOrders = orders.filter(o => o.side === openSide)
const exitOrders  = orders.filter(o => o.side === closeSide)
```

`runOnce` 的兜底从 `0` 改回订单层 fill_sz：

```sql
SELECT t.instrument_id, t.pos_side, t.side, t.order_id,
       COALESCE(f.real_fill, t.fill_sz::numeric)::text AS fill_sz,
       ...
FROM trade_orders t
LEFT JOIN (SELECT order_id, SUM(fill_qty::numeric) AS real_fill
          FROM trade_fills GROUP BY order_id) f ON f.order_id = t.order_id
WHERE COALESCE(f.real_fill, t.fill_sz::numeric) > 0
```

## 验证

- 16/16 单测通过（含 short/long 方向用例 + fills 回落用例）
- 清表重跑：14 条全部 `entry <= exit`；short 组 pnl 非 0；老 long 单（XRP 7/06、BNB 7/03 等）无 fills 匹配但经回落 fill_sz 恢复，不再丢

## 关联

- Bug 模式：[BUG-010](../bugs/pattern-index.md#bug-010settleroundtrip-方向写反导致-short-组-pnl0--时间颠倒)（方向写反）、[BUG-009](../bugs/pattern-index.md#bug-009okx-拆单时订单层-fill_sz-汇总不全导致-roundtrip-缺失)（fills 汇总，含本次回归）
- 修复变更：openspec/changes/fix-roundtrip-short-direction/
- 上游经验：[lesson-043](./lesson-043-exchange-order-fill-qty-authoritative.md)（fills 权威成交量）
