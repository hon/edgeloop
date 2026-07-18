## 1. 重写聚合算法

- [x] 1.1 在 `round-trip-settler.ts` 将 `runOnce` 的"整组净归零只出一条"逻辑改为游标扫描 + 归零边界切分多个 RoundTrip
- [x] 1.2 提取私有方法 `settleOneRoundTrip(instrumentId, posSide, rtOrders)` 复用幂等插入 + `fill_detail_ids` 关联
- [x] 1.3 维护 `before !== 0 && Math.abs(net) < 1e-9 && hasBuy` 的归零触发判定（容差规避浮点累加误差）

## 2. 测试覆盖

- [x] 2.1 更新 `round-trip-settler.test.ts`：保留原有用例（开仓加仓平仓 / 部分平仓不结算 / 净持仓>0 无平仓 / 幂等跳过 / fill_detail_ids）
- [x] 2.2 新增用例：同一标的多次开平切分多个 RoundTrip、加仓全平再开仓全平、仍持仓不结算、浮点容差归零、真实未平持仓不误判

## 3. 文档同步

- [x] 3.1 更新 `openspec/specs/services--trading/spec.md` RoundTripSettler Requirement（多 RT 切分语义 + 新 Scenario）
- [x] 3.2 更新 `openspec/specs/services--trading--summary-core/spec.md` RoundTrip 定时轮询结算 Requirement（trade_orders 数据源 + 多 RT 切分）
- [x] 3.3 更新 `fix-roundtrip-settler-multiple-rt/design.md` 归零判定注释（容差理由）
