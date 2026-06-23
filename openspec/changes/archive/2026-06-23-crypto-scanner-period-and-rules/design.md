## Context

当前 ScannerPage 的 `interval` 硬编码为 '1h'（后端默认），且只有 RSI 超卖一条规则。用户需要可选的周期和规则。

## Goals / Non-Goals

**Goals:**
- IntervalPicker 组件：按钮组选择 5m/15m/30m/1h/4h/1D/1W，默认 1D
- 注册 macd-cross 和 bollinger-touch 规则到 Strategy Runner
- ScannerPage 将 interval 传递给 `scanAllStream`

**Non-Goals:**
- 不改变后端 scanner-all-routes 的默认值（由前端传参覆盖）
- 不实现多规则组合扫描（仍单规则）

## Decisions

### Decision 1: IntervalPicker 组件设计

与已移除的 MarketSelector 相同的按钮组样式，水平排列常用周期。

### Decision 2: 规则列表自动加载

规则列表已由 `GET /api/rules` 动态加载，注册新规则后前端自动显示，无需额外改动。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| 更多规则 + 周期增加 bundle 体积 | 极小（组件代码少，规则为纯函数） |
| 新规则可能覆盖不全 | MVP 先加 2 条，后续按需增补 |
