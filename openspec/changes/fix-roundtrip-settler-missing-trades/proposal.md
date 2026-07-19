## Why

写总结页 `/summary/write` 的「选择交易」下拉框列出的已结算交易，与 OKX 平台历史订单不一致：用户 OKX 平台显示 7 笔已平仓交易（7/13–7/18），但本系统 `round_trips` 仅 14 笔（其中 7/12 之后仅 2 笔），导致 5 笔真实交易无法被复盘。

经对生产数据库（`trade_orders` / `trade_fills` / `round_trips`）与 `RoundTripSettler.runOnce` 算法的逐层复现，定位到三类根因：

1. **`trade_fills` 2 天窗口过期后回退 `fill_sz` 导致净值算错**
   `runOnce` 以 `COALESCE(f.real_fill, t.fill_sz)` 作为成交量。当订单超过 OKX `/trade/fills` 的 2 天窗口，`trade_fills` 为空，回退到 `trade_orders.fill_sz`。但 OKX `orders-history` 的 `fillSz` 在拆单/部分成交时**不可靠**（实测 BNB 显示 94/125，实际应为 125/125），导致净持仓 `125-94=31≠0`，RoundTrip 永不归零 → 整组丢失。

2. **同一 (instrument, pos_side) 组内多笔 RoundTrip 被错误合并**
   净值追踪仅在「累计持仓精确归零」时切分。当两组开平仓交错（如 VIRTUAL 7/18：开181→开170→平170→平181），净值序列为 `181→351→181→0`，仅在末尾归零，于是两笔独立交易被合成一笔、另一笔被丢弃（OKX 显示为 03:12 与 00:04 两笔，本系统只剩 1 笔）。

3. **残差净值阻断归零判定**
   因 `fill_sz` 回退不准，部分组净值残余非零（实测 PUMP-long 残差 4、BTC 残差 0.09），导致本应闭合的交易无法触发 `justClosed`，整组不结算（BTC 7/16、PUMP 7/18 数据本身正确却未生成）。

> 注：用户最初猜测的「时区不一致」经核对**不成立**——`cTime` 为 Unix 毫秒 UTC，存储为 `TIMESTAMPTZ`，`2026-07-17 21:41:23 UTC` = `2026-07-18 05:41:23 (UTC+8)`，与 OKX 平台显示完全吻合。真正的差异来自结算算法漏算交易。

## What Changes

重做 `RoundTripSettler` 的结算核心，使其输出与 OKX 平台历史订单一一对应：

- **以持仓账本（position ledger）替代单一净值游标**：按时间顺序维护每笔未平持仓，每次平仓优先冲抵最早的开仓，当某笔开仓被完全冲抵即切出一个 RoundTrip（支持交错开平仓的正确拆分）。
- **成交量为权威来源，且扩大可追溯窗口**：优先用 `trade_fills.fill_qty`（按 order_id 汇总）；当 `trade_fills` 缺失时不再直接回落到不可靠的 `fill_sz`，而是回落到「该订单在 OKX `orders-history` 中的 `fillSz` 与同组已确认成交量取较大值」或标记待补，避免净值为负残差。
- **放宽归零判定容差并消除残差**：以成交量精度（1e-9）容差判定归零，并对分笔成交的浮点累加做定点归一，杜绝 0.09 类残差阻断。
- **`entry_time`/`exit_time` 以 `c_time`/`u_time` 兜底，禁止 NULL 入库**：`u_time` 为空时回落到同组最后订单的 `c_time`。

## Capabilities

### New Capabilities
<!-- 无新增能力，均为现有结算器的行为修正 -->

### Modified Capabilities
- `services--trading--round-trip-settler`: 修正 RoundTrip 分组/净值结算逻辑，保证与 OKX 历史订单一致；扩大 `trade_fills` 缺失时的成交量回退策略；消除残差阻断。

## Impact

- **代码**：`src/services/trading/server/round-trip-settler.ts`（核心重写）、对应单测 `src/services/trading/server/test/round-trip-settler.test.ts`
- **数据**：重跑 settler 后，缺失的 5 笔 RoundTrip（VIRTUAL×2、PUMP×2、BTC、BNB）将补入 `round_trips`，「选择交易」下拉框与 OKX 对齐
- **依赖**：无新依赖；`trade_orders` / `trade_fills` 表结构不变
- **风险**：结算为幂等插入（`exit_time` 去重），重跑安全；需确认旧的错误合并记录（VIRTUAL 合并那笔）在重算后能被正确覆盖或保留为独立两笔（通过更精确的去重键）
