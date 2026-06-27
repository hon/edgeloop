## Why

A 股 Scanner 当前默认数据源为 `tickflow`（免费层仅支持日线），限制了 K 线周期选择（仅 1D）。切换为 `pytdx`（通达信）可利用其 `1h/1D/1W` 多周期支持，提供更丰富的扫描粒度。

## What Changes

- `ScannerPage.tsx`：默认数据源 `tickflow` → `pytdx`
- `IntervalPicker.tsx`：周期列表 `['1D']` → `['1h', '1D', '1W']`
- `ScannerPage.tsx`：`getScanDays` 恢复 1h（60 天）和 1W（730 天）分支
- 测试 mock 和断言：symbol 格式 `TICKFLOW:000001` → `PYTDX:000001`
- `README.md`：更新数据源和周期描述

## Capabilities

### Modified Capabilities

- `apps--a-shares--scanner-ui`：默认数据源改为 pytdx，可用周期扩展为 1h/1D/1W

## Impact

- 受影响文件：ScannerPage.tsx, IntervalPicker.tsx, handlers.ts, ScannerPage.test.tsx, README.md
- 无破坏性变更：后端 scanner 服务通过 `source` 参数接收数据源，pytdx 早已支持
