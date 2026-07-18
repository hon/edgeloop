## 1. Settler 数据源切换（core）

- [ ] 1.1 在 `round-trip-settler.ts` 将 `FillRow` 接口改为 `OrderRow`，字段改为 `trade_orders` 对应（`instrument_id, pos_side, side, order_id, fill_sz, avg_px, c_time, u_time, pnl, fill_fee`）
- [ ] 1.2 将 `runOnce` 主查询 `FROM trade_fills` 改为 `FROM trade_orders`，列名按映射替换，过滤 `fill_sz > 0`
- [ ] 1.3 净持仓计算 `fill_qty → fill_sz`；开仓时间取组内首笔 `c_time`，平仓时间取末笔平仓订单 `u_time`（稳定 exit_time，§3.1.1）
- [ ] 1.4 net_pnl 沿用现有逻辑：优先 `pnl` 之和，否则回退 `卖出额(fill_sz*avg_px, sell) - 买入额(buy) - 手续费(fill_fee)`
- [ ] 1.5 幂等去重键 `exit_time` 改用稳定的末笔平仓 `u_time`

## 2. fill_detail_ids 关联

- [ ] 2.1 在 `round-trip-settler.ts` 聚合每条 RoundTrip 后，查询 `trade_fills` 落在 `[entry_time, exit_time]` 闭区间内、同 `(instrument_id, pos_side)` 的 `trade_id`，收集为 `fill_detail_ids`
- [ ] 2.2 INSERT `round_trips` 语句增加 `fill_detail_ids` 列写入

## 3. round_trips 建表加列

- [ ] 3.1 在 `src/services/trading/server/index.ts` bootstrap 建表逻辑追加 `ALTER TABLE round_trips ADD COLUMN IF NOT EXISTS fill_detail_ids TEXT[] NOT NULL DEFAULT '{}'`

## 4. FILLS_LOOKBACK_MS 语义修正

- [ ] 4.1 `archive-service.ts` 将 `FILLS_LOOKBACK_MS` 从 30 天改为 2 天，加注"对 `/fills` 无效，仅语义标注，对齐 README"

## 5. instType 盲区修复（TS 侧）

- [ ] 5.1 `archive-service.ts` 的 `syncFills` / `syncOrders` 对 `['SWAP','SPOT','FUTURES','MARGIN','OPTION']` 循环调用 `client.getFills` / `getOrdersHistory` 并合并结果
- [ ] 5.2 确认 `engine-client.ts` 的 `GetFillsParams` / `GetOrdersHistoryParams` 已支持 `instType` 透传（已支持，无需改；若缺失则补）

## 6. 测试与验证

- [ ] 6.1 更新 `round-trip-settler.test.ts`：mock `FROM trade_orders` 替代 `trade_fills`，断言 `fill_detail_ids` 关联逻辑
- [ ] 6.2 trading 服务 `tsc` 类型检查通过
- [ ] 6.3 跑 `sync:orders`（begin=30天）回填 `trade_orders`，验证行数 > 0
- [ ] 6.4 重启 trading 服务触发 settler 首启 `runOnce`，验证 `SELECT COUNT(*) FROM round_trips` 显著 > 3
- [ ] 6.5 跑 `sync:fills`（begin=2天）回填 `trade_fills`，重启 trading 验证 `fill_detail_ids` 近期 RoundTrip 非空
- [ ] 6.6 浏览器 `http://localhost:5174/summary/write` 确认 RoundTrip 列表覆盖全月
