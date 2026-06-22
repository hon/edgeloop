## Context

A 股市场"待同步 bar 数"估算当前使用日历时间除法公式：

```
estimatedMissingBars = Math.floor((effectiveNow - lastTimestamp) / intervalMs)
```

该公式将周末和节假日也当作交易时间，导致严重高估。此前已两次修复（BUG-002 引入 `getEffectiveNow` 截断到收盘时间、BUG-005 增加跨日 clamp），但都只打补丁未触及算法本质。

当前实际数据：`lastTimestamp_1D` = 2026-06-18 15:00 CST（周四），`effectiveNow` = 2026-06-22 15:00 CST（周一），6月19日（周五）为端午节假期。
- 日历公式：4 天 → 4 bars ❌
- 正确：1 个交易日（周一）→ 1 bar ✅

## Goals / Non-Goals

**Goals:**
- A 股待同步估算按真实交易日历计算，周末、法定节假日自动排除，调休补班自动计入
- `getEffectiveNow()` 市场类型判断可扩展（非仅 crypto vs a-stock）
- 日内周期（1h、5m 等）按每天固定 bar 数 × 交易日数估算

**Non-Goals:**
- 不实现完整的交易日历查询 API（仅内部使用 `isWorkday()` 单函数）
- 不处理日内周期的部分交易日（如 lastTimestamp 在当天 11:30 而非 15:00）——按整天估算已足够准确
- 不处理 1W/1M 周期的精确交易日计数——保留原日历公式

## Decisions

### D1: 选择 `chinese-workday` 作为节假日数据源

**备选方案**：

| 方案 | 优点 | 缺点 |
|------|------|------|
| `@kang8/chinese-holidays` | TypeScript 原生支持 | 需传入 Date 对象，我们的代码全程 UTC 时间戳 |
| `chinese-workday` ✅ | 直接接受时间戳参数、LRU 缓存、零依赖 | 数据需包作者每年更新 |
| 自建 `holidays.json` 配置 | 完全可控 | 每年手动维护，遗漏风险高 |

**选定** `chinese-workday`：API 简单（`isWorkday(ts)` 一个函数），与项目的毫秒时间戳体系直接对接。

### D2: `getEffectiveNow()` 使用 switch/case 替代 if-else

当前代码：
```typescript
if (autoSync?.marketType !== 'a-stock') return Date.now()  // 默认一切非 A 股 = crypto
```

问题：未来新增外汇、期货等市场时，需要改动两处（`getEffectiveNow` + `countTradingBars`），且负向逻辑不直观。

改为：
```typescript
switch (autoSync?.marketType) {
  case 'a-stock': return getAStockEffectiveNow(autoSync!)
  // 未来扩展点（case 'forex' / 'futures-cn' 等）
  default: return Date.now()  // crypto 和其他 7×24 市场
}
```

优势：新增市场类型仅需加一个 case + 实现对应函数，默认兜底语义明确（`default` = 7×24 市场）。

### D3: 待同步计算公式按周期类型区分

```
日内周期（1h, 5m, 15m, 30m, 4h）:
  estimatedMissingBars = countTradingDays(lastTimestamp, effectiveNow) × barsPerTradingDay
  barsPerTradingDay = 240 分钟 / intervalMinutes
  （A 股每天 09:30-11:30 + 13:00-15:00 = 240 分钟交易时间）

日线（1D）:
  estimatedMissingBars = countTradingDays(lastTimestamp + 1day, effectiveNow)
  // +1day 避免把 lastTimestamp 所在日重复计数

周线/月线（1W, 1M）:
  保留原公式 estimatedMissingBars = Math.floor((effectiveNow - lastTimestamp) / intervalMs)
  原因：粒度粗，日历天误差可接受
```

### D4: 移除 A 股特殊 clamp 逻辑

BUG-005 新增的 `if (lastBarDay === todayDay) { effectiveNow = Math.min(...) }` 在新算法下不再需要：
- 如果 lastBar 是今天收盘 → `countTradingDays(effectiveNow, effectiveNow) = 0`，自然归零
- 如果 lastBar 是上周五 → `countTradingDays` 正确跳过周末和节假日

## Risks / Trade-offs

| 风险 | 影响 | 缓解 |
|------|------|------|
| `chinese-workday` 数据覆盖期间 | 2026 年端午节等已覆盖，已验证。极端远期假日可能未更新 | 包作者每年更新，fallback 为周末过滤（基本正确） |
| 日内周期估算按整天计算 | lastTimestamp=11:30 时当天多算 4h 的 bar | 误差上限 1 天 × barsPerTradingDay（1h 多 4 根），可接受 |
| 不同标的同步进度不同，取 max(lastTimestamp) 可能高估 | 部分标的新于全量 | 合理近似，完全精确需逐标的待同步数（复杂度太高） |
