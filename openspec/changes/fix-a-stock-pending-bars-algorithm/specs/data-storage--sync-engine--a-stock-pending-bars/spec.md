# A 股待同步 Bar 数估算

> 替代 `Math.floor((effectiveNow - lastTimestamp) / intervalMs)` 日历时间公式，
> 基于交易日历和交易时段准确估算 A 股市场的待同步 bar 数。

## 数据流

```
lastTimestamp (K线最后时间 UTC)
       │
       ▼
 effectiveNow (收盘截断后 UTC) ──┬── countTradingDays() ──→ 日线(1D) 待同步 = N
       │                         │
       ▼                         └── × barsPerTradingDay ──→ 日内周期(1h/5m等) 待同步 = N × M
 autoSync 配置
   ├─ marketType: 'a-stock'
   ├─ closeHour / closeMinute
   └─ timezoneOffsetMin (可选，默认 480)
```

## 数据结构

### 输入

| 字段 | 类型 | 来源 | 说明 |
|------|------|------|------|
| `lastTimestamp` | `number` (ms UTC) | sync.state.json 各标的 max | 已同步 K 线的最后收盘时间 |
| `effectiveNow` | `number` (ms UTC) | `getEffectiveNow()` 输出 | 有效当前时间（收盘后截断到收盘） |
| `autoSync` | `AutoSyncConfig` | sync.config.json | 含 marketType、closeHour 等 |

### 输出

| 字段 | 类型 | 说明 |
|------|------|------|
| `estimatedMissingBars` | `number` | 估算待同步 bar 数（含所有标的最大值） |

## 函数规范

### `isTradingDay(utcTimestamp, tzOffsetMs): boolean`

判断给定 UTC 时间戳对应的日历日是否为 A 股交易日。

- 使用 `chinese-workday` 的 `isWorkday()` 判断（含法定节假日和调休补班）
- 若 `chinese-workday` 不可用，回退到周末过滤（周一至周五 → true）

### `countTradingDays(fromUTC, toUTC, tzOffsetMs): number`

计算 `[fromUTC, toUTC)` 区间内的交易天数。

- 逐日历日遍历，使用 `isTradingDay()` 判断
- 遍历起点：`fromUTC` 的次日午夜（避免把 `lastTimestamp` 所在日重复计数）
- 遍历终点：`toUTC`（不含，即 `cursor < toUTC`）

### `getEffectiveNow(autoSync): number`

获取当前有效时间（UTC 毫秒）。

- `marketType` 为非 `'a-stock'` → `Date.now()`
- `marketType` 为 `'a-stock'`：
  - 工作日（isTradingDay=true）：`min(Date.now(), 今日收盘时间)`
  - 非工作日（isTradingDay=false）：回溯到上一个交易日的收盘时间

### `countTradingBars(interval, lastTimestamp, effectiveNow, autoSync): number`

统一入口，根据周期类型路由到对应策略。

| 周期类型 | 策略 |
|---------|------|
| `1D` | `countTradingDays(lastTimestamp, effectiveNow, tz)` |
| 日内（`1h`, `5m`, `15m`, `30m`, `4h` 等） | `countTradingDays(...) × barsPerTradingDay` |
| `1W`, `1M` | 保留日历公式 `Math.floor((effectiveNow - lastTimestamp) / intervalMs)` |

`barsPerTradingDay` 计算方式：
- `totalMinutes = tradingHours 各时段分钟数之和`
- `barsPerTradingDay = Math.floor(totalMinutes / intervalMinutes)`
- A 股默认：240 分钟/天

## 配置扩展

`AutoSyncConfig` 新增可选字段（`src/data-storage/sync-engine/src/config.ts`）：

```typescript
export interface AutoSyncConfig {
  // ... 现有字段 ...
  /** 交易时段列表（仅非 7×24 市场）。不配置时 A 股默认 [09:30-11:30, 13:00-15:00] */
  tradingHours?: Array<{ start: string; end: string }>
  /** 时区偏移分钟数（默认 480 = Asia/Shanghai UTC+8） */
  timezoneOffsetMin?: number
}
```

## 示例场景

**场景：lastTimestamp = 2026-06-18 15:00 CST（周四），effectiveNow = 2026-06-22 15:00 CST（周一），6月19日为端午节假期**

```
交易日：6月18日（已同步，不计数）→ 6月19日（假期）→ 6月20日（周六）→ 6月21日（周日）→ 6月22日（周一，交易日）
countTradingDays = 1

1D: 1 bar ✅ （原算法: 4）
1h: 1 × 4 bars/day = 4 ✅ （原算法: 96）
```

## 关联文档

- [同步引擎 README](../../../src/data-storage/sync-engine/README.md)
- [编排层 Admin 路由](../../../src/ai-orchestrator/server/src/routes/admin.ts)
- [lesson-014 金融市场时间计算](../../../knowledge/lessons/lesson-014-market-aware-time.md)
- [BUG-002 金融市场时间计算未考虑本地规则](../../../knowledge/bugs/pattern-index.md#bug-002金融市场时间计算未考虑本地规则)
- [BUG-005 跨日时间窗口截断](../../../knowledge/bugs/pattern-index.md#bug-005跨日时间窗口截断导致待同步归零)
