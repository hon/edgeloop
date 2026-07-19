## Why

用户核对 OKX 真实成交历史发现：`round_trips` 中所有 **short（空单）方向**的 RoundTrip 全部 `net_pnl = 0` 且 `entry_time` / `exit_time` 时间颠倒（exit 早于 entry），而 long（多单）方向完全正确。

根因已定位：`round-trip-settler.ts` 的 `settleOneRoundTrip` **写死了 `side === 'buy'` 为开仓、`side === 'sell'` 为平仓**，但这是 long 的语义。short 方向恰好相反——**sell 开空、buy 平空**。

后果：
- entry/exit 取反 → 时间颠倒、settler 用 `exitOrders` 的 `u_time` 作 exit 实际取到开仓单时间
- pnl 计算：`closedOrders = exitOrders.filter(pnl != null)`，而 `exitOrders` 是 `side==='sell'` 的单 → short 的 sell 单 `pnl` 全为 0（OKX 只在平仓单 buy 上给 pnl）→ 走回退公式且方向算反 → pnl=0

long 方向碰巧与写死假设一致，所以没暴露。这是 settler 的方向假设 bug，与之前的 fill_sz 数据 bug 无关。

## What Changes

- **`settleOneRoundTrip` 按 `pos_side` 判定开/平仓方向**，不再写死 `side`：
  - `pos_side = 'long'`：buy = 开仓(entry)、sell = 平仓(exit)
  - `pos_side = 'short'`：sell = 开仓(entry)、buy = 平仓(exit)
- `entry_time` / `exit_time` / `pnl` 计算全部跟随正确方向。
- `entry_order_ids` / `exit_order_ids` 同样跟随方向（short 时 entry=buy 平仓单、exit=sell 开仓单）。
- `runOnce` 的净持仓累加逻辑**不受影响**（它用 `net += side==='buy' ? qty : -qty`，对 short 来说 buy 是减仓、sell 是加仓，累加方向本就正确，归零切分正常）。

## Capabilities

### New Capabilities
- `services--trading--round-trip-settler`: RoundTrip 结算器对 long/short 双向的开平仓语义契约——entry/exit/pnl/order_ids 必须按 `pos_side` 判定方向，禁止写死 `side`。

### Modified Capabilities
<!-- 无 -->

## Impact

- 代码：`src/services/trading/server/round-trip-settler.ts`（`settleOneRoundTrip` 方向判定 + 字段取值）
- 测试：`src/services/trading/server/test/round-trip-settler.test.ts`（新增 short 组方向用例）
- 数据：修复后需**清空 `round_trips` 并重跑 settler**，否则库中已存在的 short 脏数据（pnl=0/时间颠倒）因幂等键（exit_time）不变而不会更新。
- 依赖：无新依赖
