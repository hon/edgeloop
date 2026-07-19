## 1. 实现修正

- [x] 1.1 `src/services/trading/server/round-trip-settler.ts` 的 `settleOneRoundTrip`：按 `posSide` 推导 `openSide`/`closeSide`（`long`: buy/sell、`short`: sell/buy），用其过滤 `entryOrders`/`exitOrders`，替换写死的 `side==='buy'`/`side==='sell'`
- [x] 1.2 确认 `entry_time`/`exit_time`/`net_pnl`/`entry_order_ids`/`exit_order_ids` 跟随新方向（`exit_time` 取 closeSide 单的 u_time，`pnl` 取 closeSide 单），notional 回退公式 `closeNotional - openNotional - fees` 跟随方向
- [x] 1.3 **回归修复**：`runOnce` 的 fills LEFT JOIN 无匹配时回落 `trade_orders.fill_sz`（非 0）。原 `COALESCE(f.real_fill, 0)` 在 OKX 窗口外旧单（无 trade_fills 匹配）会整组丢失（净持仓算成未归零）→ 清表重算丢数据。改为 `COALESCE(f.real_fill, t.fill_sz::numeric)`

## 2. 测试

- [x] 2.1 新增 short 组用例：sell 开空 + buy 平空，断言 entry_time 取自 sell、exit_time 取自 buy、net_pnl 取 buy 单 pnl（非 0）
- [x] 2.2 现有 long 组用例回归：行为不变（仍 buy=entry、sell=exit、pnl 取 sell）
- [x] 2.3 修正 fills 回落用例：新增「窗口外旧单回落 fill_sz 后净持仓归零并结算」断言不丢单

## 3. 验证

- [x] 3.1 运行 `round-trip-settler.test.ts` 全部通过（16/16）
- [x] 3.2 清空 `round_trips` 重跑 settler：14 条，全部 entry < exit；short 组（SOL/BTC/PUMP 等 9 条）pnl 非 0；老 long 单（XRP/BNB/GRASS 等 5 条）无 fills 匹配但经回落 fill_sz 恢复，不再丢
