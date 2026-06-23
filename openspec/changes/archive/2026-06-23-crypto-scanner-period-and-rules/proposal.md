## Why

当前数字货币 Scanner 硬编码使用 1h 周期和仅提供 RSI 超卖一条规则，用户无法选择周期和其他规则类型。需要增加周期选择器和更多规则，让用户可根据需求自由组合。

## What Changes

1. **新增 IntervalPicker 组件** — 提供 5m/15m/30m/1h/4h/1D/1W 周期选项，默认 1D
2. **新增 2 条内置规则** — MACD 金叉/死叉 + 布林带触及上下轨
3. **更新 ScannerPage** — 添加 interval 状态，传递给 scan API
4. **更新 scan.ts API** — scanAllStream 请求体增加 interval 字段
5. **更新测试**

## Capabilities

### New Capabilities

- `apps--crypto--scanner-ui`: 新增 IntervalPicker 周期选择组件 + MACD/布林带规则

## Impact

- `src/apps/crypto/web/` — 新增 IntervalPicker 组件，修改 ScannerPage/scan.ts
- `src/strategy-signal/strategy-runner/src/rules/` — 新增 2 条规则（macd-cross, bollinger-touch），更新 index.ts 注册
