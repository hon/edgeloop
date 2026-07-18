# 设计：持仓归零边界切分算法

## 算法描述

对每组 `(instrument_id, pos_side)`（按 `c_time` 升序的订单序列），维护一个累计持仓游标 `net` 和当前未结算回合的订单缓冲 `rtOrders`：

```
net = 0
rtOrders = []
hasBuy = false
for each order in sorted(group):
    qty = Number(order.fill_sz)
    if side == buy: hasBuy = true
    before = net
    net += (side == buy ? +qty : -qty)
    rtOrders.push(order)
    if before != 0 and net == 0 and hasBuy:
        settleOneRoundTrip(rtOrders)   // 切出一个 RoundTrip，exit = 当前这笔
        rtOrders = []
        hasBuy = false
// 循环结束后若 net != 0：仍有未平仓持仓，不结算（正确）
```

## 关键决策

1. **归零判定用 `before !== 0 && Math.abs(net) < 1e-9`**：`before !== 0` 排除所有 `before=0` 的过渡（空回合、首笔开仓 `0→正数`、异常 `0→负数`），避免误判；`Math.abs(net) < 1e-9` 容差比较替代严格 `=== 0`——`fill_sz` 经 `Number()` 转 double 累加后，完全平仓的真实误差约 1e-15 量级，严格相等会漏判归零边界。EPSILON=1e-9 远小于 OKX 最小变动单位（0.001），不会把 BTC 净 +0.09 这类真实未平持仓误判为归零。
2. **exit_time = 触发归零那笔平仓单的 `u_time`**（无 `u_time` 回退 `c_time`）：稳定且语义正确（平仓时刻）。
3. **entry_time = 该回合首笔 buy 的 `c_time`**。
4. **net_pnl 计算不变**：优先平仓单 `pnl` 之和，否则回退 `卖出额 - 买入额 - 手续费`。
5. **`fill_detail_ids` 关联不变**：按 `[entry_time, exit_time]` 闭区间查 `trade_fills`。
6. **幂等键不变**：`(instrument_id, side, exit_time)`。

## 复杂度

单次扫描 O(n)，无嵌套循环，无额外 DB 查询（每组独立结算，幂等检查与原有一致）。
