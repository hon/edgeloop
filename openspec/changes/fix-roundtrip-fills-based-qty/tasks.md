## 1. 实现修正

- [ ] 1.1 修改 `src/services/trading/server/round-trip-settler.ts` 的 `runOnce` SQL：用 `LEFT JOIN (SELECT order_id, SUM(fill_qty) AS real_fill FROM trade_fills GROUP BY order_id)` 替换 `fill_sz` 列，取 `COALESCE(real_fill, 0)::text AS fill_sz`
- [ ] 1.2 确认 `OrderRow.fill_sz` 取值路径（`Number(r.fill_sz)`）无需改动，数据源已变

## 2. 测试

- [ ] 2.1 在 `round-trip-settler.test.ts` 新增用例：构造一笔 sell 订单 `fill_sz=156` + `trade_fills` 中该 `order_id` 5 笔成交合计 170，断言净持仓归零并切出 1 个 RoundTrip
- [ ] 2.2 新增用例：`trade_fills` 无该订单明细时回落 0，不破坏累加

## 3. 验证

- [ ] 3.1 运行 `round-trip-settler.test.ts` 全部通过
- [ ] 3.2 对 DB 重跑 `runOnce`，验证 VIRTUAL-USDT long 组（7/17）生成 1 条 RoundTrip，其余组数量不变
