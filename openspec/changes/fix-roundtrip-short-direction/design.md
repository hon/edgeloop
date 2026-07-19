## Context

`round-trip-settler` 当前 `settleOneRoundTrip` 写死：
```ts
const entryOrders = rtOrders.filter((r) => r.side === 'buy')
const exitOrders  = rtOrders.filter((r) => r.side === 'sell')
```
这只在 `pos_side = long` 时成立（buy 开仓、sell 平仓）。`pos_side = short` 时语义相反（sell 开空、buy 平空），导致 short 组 entry/exit/pnl/order_ids 全部取反。

长单方向碰巧一致，所以 Bug 只在 short 组暴露。修后用 `pos_side` 推导方向。

## Goals / Non-Goals

**Goals:**
- `settleOneRoundTrip` 的开/平仓方向按 `pos_side` 推导，long/short 都正确。
- entry_time / exit_time / net_pnl / entry_order_ids / exit_order_ids 全部跟随正确方向。
- `runOnce` 的净持仓归零切分逻辑不动（它用 `side==='buy' ? +qty : -qty`，对 short 来说 buy 减仓、sell 加仓，累加方向本就正确）。

**Non-Goals:**
- 不改 `runOnce` 的归零边界算法。
- 不处理 trade_fills 窗口外缺失（独立问题，见 fix-roundtrip-fills-based-qty 的已知限制）。
- 不重拉 OKX 历史（7 月数据缺口是同步窗口问题，不在本次范围）。

## Decisions

**决策 1：用 `pos_side` 推导方向，而非加 `isOpen` 字段**
- 在 `settleOneRoundTrip` 内按 `posSide` 计算 `isLong = posSide === 'long'`，再：
  - `openSide  = isLong ? 'buy'  : 'sell'`
  - `closeSide = isLong ? 'sell' : 'buy'`
  - `entryOrders = rtOrders.filter(r => r.side === openSide)`
  - `exitOrders  = rtOrders.filter(r => r.side === closeSide)`
- 理由：零新字段、零 schema 变更，仅修正过滤条件。替代方案（在 OrderRow 加 `isOpen` 列）改动面大且无收益。

**决策 2：pnl 计算路径不变，仅 entry/exit 过滤跟随方向**
- `closedOrders = exitOrders.filter(pnl != null)` 现在 `exitOrders` 对 short 是 buy 单（OKX 确实把 pnl 放在平仓单上）→ 能正确取到 pnl，不再走回退公式得 0。
- 回退公式 `sellNotional - buyNotional` 保持，但仅当平仓单 pnl 缺失时用，方向由 `side` 自然正确（short 平仓是 buy，buyNotional 即平仓额，公式语义正确）。

**决策 3：修复后需清表重跑**
- 库中已存在的 short RoundTrip 因幂等键 `(instrument_id, side, exit_time)` 不变，重跑不会更新脏数据。需在合并后 `DELETE FROM round_trips` 再让 settler 重算（或手动触发一次 runOnce）。

## Risks / Trade-offs

- [Risk] 清 `round_trips` 会丢失已写的 summary 关联（summary.round_trip_id 外键）→ Mitigation：清表前确认 summary 是否引用这些 short RT；本仓库当前 summary 为空或无关，可接受。若有关联需先备份。
- [Risk] 某些交易所/标的 `pos_side` 字段缺失或存错 → Mitigation：现有 `trade_orders.pos_side` 已正确存储（实测 BTC short 的 pos_side='short' 无误），不引入新假设。

## Migration Plan

1. 改 `settleOneRoundTrip` 方向推导。
2. 补 short 方向单测。
3. 跑测试。
4. 合并后：`DELETE FROM round_trips;` 清空 → 重启/触发 settler runOnce 重算。
5. 校验 short 组 pnl 非 0、entry<exit。

回滚：`git revert`。

## Open Questions

无。
