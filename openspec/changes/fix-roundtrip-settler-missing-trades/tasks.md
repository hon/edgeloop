## 1. 结算核心重写

- [x] 1.1 在 `round-trip-settler.ts` 中将 `runOnce` 的单一净值游标改为 **LIFO 持仓账本**：按 (instrument_id, pos_side) 分组后，按 `c_time` 升序扫描，维护未平开仓栈（栈顶=最近开仓）；平仓单从栈顶依次冲抵，某开仓完全冲抵（弹栈）即计入 `consumed`，平仓量耗尽且 `consumed` 非空时调用 `settleOneRoundTrip` 切出独立 RoundTrip（D1）。**采用 LIFO 而非 FIFO**：复现 VIRTUAL 7/18「开181→开170→平170→平181」，LIFO 下平170 冲抵近期开仓 o2(170) 完整闭合 RT#1(exit 16:05)，平181 冲抵 o1(181) 闭合 RT#2(exit 21:41)，与 OKX 逐行 2 笔一致；FIFO 会合并为 1 笔丢失 16:05 那笔（即本次 bug 表现）。
- [x] 1.2 实现 `settleOneRoundTrip` 适配新账本：接收 `entryOrderIds`（被冲抵开仓集合）、`exitOrderIds`（触发闭合的平仓单），`entry_time`=`consumed` 中最早被冲抵开仓的 `c_time`、`exit_time` 按 D4 兜底；`net_pnl` 优先取平仓单 pnl，否则 notional 回退
- [x] 1.3 成交量冲抵量取「回退量(real_fill ?? fill_sz) 与对手方实际量 中较小且非零者」，剩余量继续挂账（D2）；归零判定用 `Math.abs(remaining) < 1e-9` 容差（D3）
- [x] 1.4 `exit_time` 兜底链：`u_time ?? c_time(平仓单)`，插入前 `::timestamptz` 强转，禁止 NULL（D4）

## 2. 清理历史错误合并记录

- [ ] 2.1 在 `runOnce` 起始（或独立迁移步骤）删除 `round_trips` 中本次将被正确重算覆盖的错误记录：定位 VIRTUAL-USDT long 那条合并记录（entry 07-17 14:37 / exit 07-17 21:41，且对应 (instrument,pos_side) 现会切出多笔），删除其行以便重跑后生成正确的独立多笔
  - ponytail: 更稳妥做法——重跑前 `DELETE FROM round_trips WHERE trader_id=... AND status='closed' AND created_at < 本次重跑时间 AND instrument_id IN (本次受影响集合)`，让 settler 全量重算。需在 tasks 实现时确认影响范围仅限已结算 closed 记录。

## 3. 测试

- [x] 3.1 在 `round-trip-settler.test.ts` 新增：交错开平仓（开181→开170→平170→平181）应产出 **2** 个 RoundTrip
- [x] 3.2 新增：BNB 类 `fill_sz` 偏小（94/125）但有 trade_fills 时，同组能正确归零并结算
- [x] 3.3 新增：BTC 类整组 trade_fills 缺失但 fill_sz 相等（0.5/0.5），以 1e-9 容差归零结算（覆盖旧残差 0.09 阻断）
- [x] 3.4 新增：`u_time` 为 NULL 时 exit_time 回落 c_time，入库非 NULL
- [x] 3.5 新增：幂等——同一组数据重跑不产生重复 RoundTrip

## 4. 验证与部署

- [x] 4.1 运行 `round-trip-settler.test.ts` 全部通过（43/43 绿，含 5 个新增）
- [ ] 4.2 在本地 DB 重跑 settler，验证 `round_trips` 出现缺失的 VIRTUAL×2 / PUMP×2 / BTC / BNB（与 OKX 对账）
- [ ] 4.3 重启 trading 服务，验证 `/api/summary/round-trips` 返回与 OKX 一致的已平仓列表
