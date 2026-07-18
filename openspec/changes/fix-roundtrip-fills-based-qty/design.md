## Context

`round-trip-settler` 当前在 `runOnce` 里直接 `SELECT ... fill_sz ... FROM trade_orders`，按 `(instrument_id, pos_side)` 分组后，以 `fill_sz` 累加维护净持仓游标，归零切分 RoundTrip。

问题：`trade_orders.fill_sz` 来自 OKX `/trade/orders-history` 的订单层 `fillSz`。当一笔订单被交易所拆成多笔成交时，该字段可能出现汇总不全（实测 VIRTUAL-USDT 16:05 的 sell 订单 `fillSz=156`，但 `trade_fills` 明细累加为 170）。净持仓因此被高估为 +43，settler 判定"未归零"而不生成 RoundTrip——而真实持仓已平仓归零。

`trade_fills` 是 OKX `/trade/fills` 的成交明细流水，每行一笔成交，含 `order_id` / `fill_qty` / `side` / `pos_side`。它是成交量的权威来源（settler 当前已用它关联 `fill_detail_ids` 复盘）。

## Goals / Non-Goals

**Goals:**
- 让 settler 的净持仓计算使用 `trade_fills` 汇总的真实成交量，修正拆单导致的净持仓误判。
- 保持切分逻辑、幂等、复盘关联不变，最小化改动面。

**Non-Goals:**
- 不重做 settler 的扫描框架或改为纯 `trade_fills` 驱动（保留 `trade_orders` 提供定价/时间字段）。
- 不处理 `trade_fills` 自身缺失（OKX 2~3 天窗口外）的场景——那是既有已知限制，不在本次范围。

## Decisions

**决策 1：JOIN 修正 `fill_sz`，而非全量改用 `trade_fills` 扫描**
- 在 `runOnce` 的 SQL 中，用 `LEFT JOIN (SELECT order_id, SUM(fill_qty) AS real_fill FROM trade_fills GROUP BY order_id)` 替换 `fill_sz` 列，取 `COALESCE(real_fill, 0)`。
- 理由：保留 `trade_orders` 的时间序（`c_time` / `u_time`）、`avg_px` / `pnl` / `fee` / `order_id` 等字段，仅修正成交量一项。改动小、回归面小。
- 替代方案（已否决）：完全基于 `trade_fills` 重排扫描——需重写时间序与订单分组逻辑，且 `trade_fills` 无 `pnl` 可靠（部分为空），风险大。

**决策 2：`COALESCE(..., 0)` 兜底**
- 若某订单在 `trade_fills` 中无对应明细（如同步尚未拉到该单 fills），回落为 0，避免 `null` 破坏累加；与既有 `WHERE fill_sz > 0` 过滤配合，不影响已正确数据。

**决策 3：测试用内存表模拟拆单**
- 单元测试构造一笔 sell 订单 `trade_orders.fill_sz=156`，但 `trade_fills` 中该 `order_id` 有 5 笔成交合计 170，断言净持仓归零并切出 RoundTrip。

## Risks / Trade-offs

- [Risk] `trade_fills` 缺失该订单明细（OKX 窗口外）→ `COALESCE` 回落 0，净持仓偏低，可能误判归零并生成"假"RoundTrip。
  → Mitigation：当前 `trade_fills` 窗口内的历史单均完整（已实测 VIRTUAL 全 9 笔明细存在）；窗口外单本就不在 `trade_orders.fill_sz` 的可靠范围内，影响与现状一致，不退化。
- [Risk] `trade_fills.order_id` 与 `trade_orders.order_id` 不一致（不同交易所字段）。
  → Mitigation：仅 OKX 走此路径（项目唯一实盘源），`order_id` 字段对齐已验证。

## Migration Plan

1. 改 `round-trip-settler.ts` 查询。
2. 补单测。
3. 跑测试 + 对 DB 重跑 `runOnce` 验证 VIRTUAL-USDT long 组生成 1 条 RoundTrip。
4. 合并 main + 归档。

回滚：单文件改动，`git revert` 即可。

## Open Questions

无。
