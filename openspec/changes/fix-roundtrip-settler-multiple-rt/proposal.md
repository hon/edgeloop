# 修复：RoundTrip 配对算法切分多个 RoundTrip

## 为什么做（Why）

已归档 change `roundtrip-settler-orders-source` 把 settler 主数据源切到 `trade_orders`，但其聚合算法存在缺陷：

**原算法**：对同一 `(instrument_id, pos_side)` 组只算一个总净持仓，只有整组恰好归零才结算**一条** RoundTrip；未归零组直接丢弃。

**实测后果**（真实 OKX 数据，97 条 SWAP 订单）：
- **BTC**：13 笔订单最终净持仓 +0.09（余数未平）→ 整组跳过 → 库里 **0 条 BTC**（用户近期实际有多笔 BTC 交易）
- **VIRTUAL**：26 笔订单最终净持仓 -590（仍有未平空头）→ 整组只出 **1 条**（用户实际 6/19~7/17 多笔交易）
- **HYPE**：同理被漏掉

用户定义的 RoundTrip 语义（交易逻辑，非个人偏好）：**同一标的 + 方向，从开仓（中间可加仓/减仓）到全部平仓归零 = 一个完整 RoundTrip**。一笔开仓→对应平仓是一个回合，多次开平应切分为多个 RoundTrip。

## 做什么（What）

重写 `round-trip-settler.ts` 的 `runOnce` 聚合逻辑：按 `c_time` 升序扫描每组订单，维护累计持仓游标；每当累计持仓从**非 0 回到 0**，即切出一个 RoundTrip（exit_time = 触发归零那笔的 `u_time`），随后开启下一个 RoundTrip；剩余未平仓持仓（net 始终未归零）不结算——对应真实仍持仓的头寸。

提取私有方法 `settleOneRoundTrip` 复用幂等插入与 `fill_detail_ids` 关联逻辑。

## 不动什么（Out of Scope）

- 数据源 `trade_orders` 不变（已验证拉取完整、正确）
- `summary.ts` 路由、`fill_detail_ids` 关联逻辑、net_pnl 计算方式均不变
- 前端展示逻辑不变（已按 exit_time 倒序）
