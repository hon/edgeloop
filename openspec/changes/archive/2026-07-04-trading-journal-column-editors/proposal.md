## Why

交易台账的「方向」和「交易时间」列当前使用纯文本输入框作为编辑器，用户体验差且不符合交易场景的实际需求。方向列需要快捷的二选一切换（多/空），交易时间列需要支持开仓→平仓时间区间的选择。

## What Changes

1. **方向列编辑器** — 从 `<input type="text" />` 替换为 `ToggleGroup`（多/空），数据类型从 `'buy' | 'sell'` 改为 `'long' | 'short'`
2. **交易时间列渲染器** — 从单时间显示改为开仓↔平仓时间区间显示，含 `↔` 双向箭头分隔
3. **交易时间列编辑器** — 从 `<input type="text" />` 替换为 `Popover + Calendar (range mode) + time inputs`
4. **TradeRecord 类型** — 新增 `exitDate`/`exitTime` 可选字段
5. **影响范围** — `TradeSide` 类型变更波及 TradingHistoryPage 的方向筛选

## Capabilities

### New Capabilities

- 无新增 capability，属于已有列类型的编辑器增强

### Modified Capabilities

- `apps--crypto--trading-journal--ledger`（台账规范）：方向列和交易时间列的编辑/渲染行为变更
- `apps--crypto--trading-journal--history`（历史交易规范）：交易时间列渲染行为同步变更

## Impact

| 文件 | 变更 |
|------|------|
| `src/apps/crypto/web/src/data/types.ts` | `TradeRecord` 加 `exitDate`/`exitTime`；`TradeSide` 改为 `'long' \| 'short'` |
| `src/apps/crypto/web/src/data/trades.ts` | mock 数据适配新字段和 `TradeSide` |
| `src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx` | direction/trade-time 列类型注册 |
| `src/apps/crypto/web/src/pages/trading-history/TradingHistoryPage.tsx` | trade-time 列类型同步；sideFilter 适配新 TradeSide |
