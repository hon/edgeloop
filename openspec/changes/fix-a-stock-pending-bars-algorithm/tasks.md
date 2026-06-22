# Tasks

## 1. 依赖与类型准备

- [x] 1.1 在 orchestrator 中安装 `chinese-workday` 依赖：`pnpm --filter @hon/edgeloop/orchestrator add chinese-workday`
- [x] 1.2 扩展 `AutoSyncConfig` 类型，新增 `tradingHours` 和 `timezoneOffsetMin` 可选字段（`src/data-storage/sync-engine/src/config.ts`）

## 2. 交易日判断基础设施

- [x] 2.1 在 `admin.ts` 中实现 `isTradingDay(utcTimestamp, tzOffsetMs)` — 封装 `chinese-workday` 的 `isWorkday()`，失败时 fallback 到周末过滤
- [x] 2.2 在 `admin.ts` 中实现 `countTradingDays(fromUTC, toUTC, tzOffsetMs)` — 逐日历日遍历，跳过非交易日

## 3. 重构 getEffectiveNow

- [x] 3.1 将 `getEffectiveNow()` 内联逻辑抽取为独立函数 `getAStockEffectiveNow(autoSync)`，使用 `isTradingDay()` 替代 `getUTCDay() === 0 || 6` 判断周末
- [x] 3.2 在 `getEffectiveNow()` 中使用 switch/case 路由，`default` 返回 `Date.now()`

## 4. 重构待同步计算

- [x] 4.1 在 `admin.ts` 中实现 `countTradingBars(interval, lastTimestamp, effectiveNow, autoSync)` — 统一入口
- [x] 4.2 更新 `aggregateIntervalStatus()` — 用 `countTradingBars()` 替换 `Math.floor((effectiveNow - lastTimestamp) / ms)` 公式
- [x] 4.3 移除 BUG-005 添加的 A 股 `lastBarDay === todayDay` clamp 逻辑（新算法自然正确处理）

## 5. 验证

- [x] 5.1 `pnpm --filter @hon/edgeloop/orchestrator build` — 编译通过
- [x] 5.2 重启服务端，验证 API 返回正确值：1D=1, 1h=4, 1W=0 ✅
- [x] 5.3 验证前端页面 `/admin/#/overview` 和 `/admin/#/sync` 显示正确