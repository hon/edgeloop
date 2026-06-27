## Context

当前 A 股 Scanner 使用 `tickflow` 作为默认数据源，但 TICKFLOW 免费层仅支持日线（sync.config.json: `intervals: ["1D"]`），导致 IntervalPicker 只能提供单一周期。PYTDX（通达信）支持 `1h, 1D, 1W`，切换后可立即恢复多周期选择。

## Goals / Non-Goals

**Goals:**
- 默认数据源从 tickflow 切换为 pytdx
- 恢复 1h 和 1W 周期选项

**Non-Goals:**
- 不修改 pytdx 适配器或后端扫描逻辑
- 不引入 MarketSelector 供用户运行时切换

## Decisions

### D1: 默认数据源 — pytdx

pytdx 通过 Python 子进程调用通达信行情服务器，覆盖 tickflow 不支持的 1h 周期。
tickflow 保留为备选（未来通过 MarketSelector 切换）。

### D2: 周期列表

`['1h', '1D', '1W']` — 与 sync.config.json PYTDX intervals 一致。

### D3: getScanDays

| 周期 | 窗口 | 理由 |
|------|------|------|
| 1h | 60 天 | 每天 4 根 × 60 = 240 根 |
| 1D | 365 天 | ~250 交易日 |
| 1W | 730 天 | ~100 根周线，足够 MACD |
