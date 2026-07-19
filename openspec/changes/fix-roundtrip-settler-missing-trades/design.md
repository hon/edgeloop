## Context

`RoundTripSettler` 是 `services/trading` 聚合进程内的后台定时任务（默认每小时），从 `trade_orders`（OKX `/trade/orders-history`）与 `trade_fills`（OKX `/trade/fills`）聚合出「一笔完整交易 = 同一 (instrument_id, pos_side) 从开仓到全部平仓归零」。其输出 `round_trips` 通过 `GET /api/summary/round-trips` 供写总结页「选择交易」下拉框使用，是复盘数据的真相源。

当前算法（`runOnce` → `settleOneRoundTrip`）存在三个缺陷，导致与 OKX 平台历史订单不一致（详见 proposal.md 根因 1/2/3）。核心症结是：用单一「累计净值游标 + 精确归零」判断 RoundTrip 边界，既无法处理交错开平仓，又依赖不可靠的 `fill_sz` 回退，残差直接阻断结算。

## Goals / Non-Goals

**Goals:**
- 结算结果（笔数、开/平仓时间、标的、方向、PnL）与 OKX 平台历史订单页一一对应
- 正确处理同一 (instrument, pos_side) 组内多笔交错开平仓，逐笔独立成 RoundTrip
- `trade_fills` 缺失时不再产生错误净值（避免整组丢失）
- 保持幂等：重跑不产生重复 RoundTrip
- 浮点累加残差不再阻断归零判定

**Non-Goals:**
- 不重新拉取 OKX 历史数据或扩展 `trade_fills` 的同步窗口（属 sync-engine 范畴，本次不动）
- 不改变 `round_trips` / `trade_orders` / `trade_fills` 表结构
- 不处理「仍持仓（net 未归零）」的 open RoundTrip 展示逻辑（前端已按 status='closed' 过滤）

## Decisions

### D1. 持仓账本（LIFO ledger）替代单一净值游标

按时间升序扫描同组订单，维护一个**未平开仓栈**（LIFO——后进先出）。每遇到一笔平仓单，从栈顶（最近开仓）依次冲抵：

- 开仓单：push 入栈（`{orderId, remaining, cTime, avgPx}`）
- 平仓单：从栈顶取开仓，按 `min(平仓剩余量, 开仓剩余量)` 冲抵；某开仓被完全冲抵（弹栈）→ 计入本笔平仓的 `consumed` 列表；平仓量耗尽后，若 `consumed` 非空 → 切出一个 RoundTrip（entry=`consumed` 中最早被冲抵开仓的 `cTime`，exit=本次平仓 `uTime`/`cTime`）
- 每笔平仓单只产出一个 RoundTrip（一次平仓事件），但可跨多个开仓冲抵

**为何 LIFO 而非 FIFO**：复现用户 OKX 真实数据 VIRTUAL-USDT 7/18「开181→开170→平170→平181」。LIFO 下平170 冲抵最近开仓 o2(170) 完整闭合 → RT#1 exit=16:05；平181 冲抵 o1(181) 完整闭合 → RT#2 exit=21:41，正好对应 OKX 逐行展示的 2 笔。FIFO 下平170 会冲抵最早开仓 o1(181)，残留 o1(11)+o2(170)，后续平181 冲抵 o1(11)+o2(170) 合并为 1 笔（exit=21:41），**丢失 16:05 那笔**——正是本次 bug 的表现。故采用 LIFO。

此模型天然支持交错开平仓（开A→开B→平B→平A 各自独立成 RoundTrip）。

### D2. 成交量权威来源与缺失回退

- 主来源：`trade_fills.fill_qty` 按 `order_id` 汇总（`real_fill`）。
- 回退：仅当 `trade_fills` 完全缺失（无该 order_id 的任何 fill）时，使用 `trade_orders.fill_sz`。
- **关键修正**：D1 的 LIFO 冲抵以「实际成交量」为准。若某开仓的 `real_fill` 缺失而回退 `fill_sz`，而对应平仓的 `real_fill` 存在，冲抵时以两者中**较小且非零**的量为当次成交，剩余量继续挂账（不报错、不丢组）。这样即便 `fill_sz` 偏小（如 BNB 94 vs 125），只要同组存在正确成交量，仍能正确归零。

### D3. 归零容差与定点归一

- 冲抵量统一用 `Number()` 转 double，但每次「某开仓是否完全冲抵」用 `Math.abs(remaining) < 1e-9` 容差判定。
- 不引入额外定点库；1e-9 远小于 OKX 最小变动单位（0.001），不会误判真实未平持仓。

### D4. 时间字段兜底

- `entry_time` = 触发该 RoundTrip 的开仓单 `c_time`（开仓单 `c_time` 必填，非空）
- `exit_time` = 触发闭合的平仓单 `u_time`；若 `u_time` 为 NULL，回落到该平仓单 `c_time`；若仍空，回落到同组最后订单 `c_time`
- 插入前 `exit_time` 经 `::timestamptz` 强转，禁止 NULL（DDL 约束 `NOT NULL`）

### D5. 幂等去重键

保持 `WHERE instrument_id = ${instrumentId} AND side = ${posSide} AND exit_time = ${exitTime}` 的现有去重逻辑；因 D1 使每笔 RoundTrip 的 `exit_time` 唯一对应一次平仓闭合，去重键仍有效，重跑安全。

## Risks / Trade-offs

- **交错开平仓拆分的语义**：OKX 历史订单页按平仓事件逐行展示。本设计按 LIFO 拆为 2 笔（平170→冲抵近期开仓 o2 完整闭合 RT#1 exit=16:05；平181→冲抵开仓 o1 完整闭合 RT#2 exit=21:41），与 OKX 逐行对应，且能覆盖用户粘贴的两笔数据。**若 OKX 实际按 FIFO 合并为 1 笔，本设计会多产出 1 笔**——但用户粘贴的 OKX 数据明确为 2 笔独立平仓（16:05 与 21:41），LIFO 与其完全一致。
- **`fill_sz` 回退仍可能偏小**：极端情况下整组 `trade_fills` 全缺失且 `fill_sz` 全部偏小，仍可能无法归零。此为该组数据本身的同步缺口，非算法可解；本次至少保证「有 `trade_fills` 的数据 100% 正确结算」。
- **历史错误合并记录**：当前 `round_trips` 中已有一笔错误合并的 VIRTUAL（07-17 14:37→21:41）。重跑后 D1 会生成 2 笔独立 VIRTUAL（含正确 exit_time），旧的合并记录因 `exit_time` 不同不会被去重覆盖——需在 tasks 中包含「清理该笔错误合并记录」的步骤（删除旧行后重跑，或重跑前清空该 instrument 的错误 closed 记录）。
