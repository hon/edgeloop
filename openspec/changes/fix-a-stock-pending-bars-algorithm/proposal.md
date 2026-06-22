## Why

A 股市场的"待同步 bar 数"（`estimatedMissingBars`）估算算法存在根本缺陷：核心公式 `Math.floor((effectiveNow - lastTimestamp) / intervalMs)` 用日历时间除以 bar 间隔，将非交易日（周末、节假日）也计入待同步，导致数据严重失真。

此前已修复了两次（BUG-002 引入 `getEffectiveNow` 截断到收盘时间、刚修复的 BUG-005 增加跨日 clamp 守卫），但都只打了补丁，没有触及算法本质。实际使用中 1D 显示 4（正确应为 1）、1h 显示 96（正确应为 4），说明当前算法在根源上不可用。

## What Changes

- **新增 `chinese-workday` 依赖**：引入中国节假日数据，支持 A 股交易日判断（含法定节假日和调休补班）
- **重构 `getEffectiveNow()`**：将 `if (marketType !== 'a-stock')` 的负向判断改为 switch/case 正向路由，为未来其他非 7×24 市场（外汇、期货）留下扩展点
- **新增 `countTradingBars()` 函数**：替代 `Math.floor((effectiveNow - lastTimestamp) / intervalMs)` 公式，按周期类型区分计算策略：
  - 日线（1D）：直接数交易天数
  - 日内周期（1h、5m 等）：交易天数 × 每天 bar 数
  - 周线/月线（1W/1M）：保留原日历天数公式（粒度粗，误差可接受）
- **移除 A 股特殊 clamp 逻辑**（刚在 BUG-005 中添加）：新算法自然正确处理跨日场景，不再需要手动 clamp

## Capabilities

### New Capabilities
- `data-storage--sync-engine--a-stock-pending-bars`: A 股市场待同步 bar 数估算算法（交易日编排 + 日内 bar 计数）

### Modified Capabilities
- `ai-orchestrator--server`: 编排层 admin 路由中 `getEffectiveNow()` 和 `aggregateIntervalStatus()` 的实现逻辑变更（非接口变更）

## Impact

- `src/ai-orchestrator/server/src/routes/admin.ts` — `getEffectiveNow()`、`aggregateIntervalStatus()` 重构
- `src/ai-orchestrator/server/package.json` — 新增 `chinese-workday` 依赖
- `src/data-storage/sync-engine/src/config.ts` — `AutoSyncConfig` 类型扩展（可选 `tradingHours` 配置）
