---
title: 交易所订单层 fillSz 不可信，净持仓必须以成交流水为准
topic: exchange-fill-qty-authoritative
related_skills: [cto-orchestrate, knowledge-curator]
gotcha: OKX /trade/orders-history 的订单层 fillSz 在拆单时汇总不全，算净持仓/持仓归零必须用 /trade/fills 的 fill_qty 按 order_id 求和
domain: 交易域
date: 2026-07-19
---

# lesson-043：交易所订单层 fillSz 不可信，净持仓必须以成交流水为准

## 上下文

edgeloop 的 RoundTrip 结算器（`round-trip-settler`）用 `trade_orders` 表（OKX `/trade/orders-history` 同步）按 `(instrument_id, pos_side)` 分组，累加 `fill_sz` 维护净持仓游标，归零切分 RoundTrip。

用户报告：OKX 后台某笔 VIRTUAL-USDT 订单已平仓，但 `round_trips` 无记录。

## 问题

`trade_orders.fill_sz` 来自 OKX 订单层的 `fillSz` 字段。当一笔订单被交易所拆成多笔成交时，`fillSz` 汇总不全。实测：

- 16:05 的 sell 订单：`trade_orders.fill_sz = 156`
- 但 `trade_fills` 明细（OKX `/trade/fills`）该 `order_id` 有 5 笔：2 + 8 + 2 + 2 + 156 = **170**

净持仓算成 +43（未归零）→ settler 正确不切分 → RoundTrip 缺失。而用 `trade_fills.fill_qty` 求和，净持仓 = 0 → 正确生成。

## 根因

订单层 `fillSz` 是交易所对单笔订单的"已成交量"汇总，**在拆单/部分成交场景下可能与实际成交流水不一致**。成交流水（`trade_fills`，每行一笔成交）才是成交量的权威来源。

## 方案

`round-trip-settler.runOnce` 主查询改为 LEFT JOIN `trade_fills` 按 `order_id` 汇总 `fill_qty`：

```sql
SELECT t.instrument_id, t.pos_side, t.side, t.order_id,
       COALESCE(f.real_fill, 0)::text AS fill_sz,
       t.avg_px, t.c_time, t.u_time, t.pnl, t.fill_fee
FROM trade_orders t
LEFT JOIN (
  SELECT order_id, SUM(fill_qty::numeric) AS real_fill
  FROM trade_fills GROUP BY order_id
) f ON f.order_id = t.order_id
WHERE COALESCE(f.real_fill, 0) > 0
ORDER BY t.instrument_id, t.pos_side, t.c_time ASC
```

`trade_orders` 仍提供定价/时间/复盘字段（avg_px/pnl/fee/c_time/u_time/order_id），仅成交量被修正为成交流水汇总。

## 验证

- 旧逻辑：VIRTUAL-USDT long 组净持仓 = +43（不生成 RoundTrip）
- 新逻辑：= 0（生成 1 条，entry 14:37 → exit 21:41，pnl=-1.31）
- 单测新增拆单用例（o2 fill_sz=156 + fills [2,8,2,2,156] → 归零切出 1 条）

## 关联

- Bug 模式：[BUG-009](../bugs/pattern-index.md#bug-009okx-拆单时订单层-fill_sz-汇总不全导致-roundtrip-缺失)
- 修复变更：openspec/changes/fix-roundtrip-fills-based-qty/
