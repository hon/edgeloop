# 自动市场数据同步设计

## 背景

目前的市场数据同步（`market-data-sync`）需要手动通过 CLI 触发。实际使用中，数据需要每天持续同步到本地，手动操作不现实。需求是：

- 每 15 分钟自动触发同步一次（最小间隔可配置）
- 智能判断每个周期是否有新 K 线产生，避免无效拉取
- 增量模式，支持关机/断点恢复
- 支持 Crypto (OKX) 和 A 股 (TickFlow) 两种市场的差异化处理

## 核心概念：同步资格判断

不再每次 cron 触发时盲目拉取所有数据，而是对每个 (exchange, symbol, interval) 三元组独立判断 "现在是否需要同步"。

### 判断规则

```
isEligible(interval, lastSyncTime, now):
  1. 若 lastSyncTime 为 undefined（从未同步）→ true
  2. 若 now - lastSyncTime < minIntervalMs（配置的最小间隔）→ false
  3. 若市场类型为 a-stock 且 interval 为 1D，且当前本地时间 < 今日 closeHour:closeMinute → false（当日 K 线未完整）
  4. 计算最新完整周期的起始时间 boundary
     - 标准周期 (3m ~ 1D)：floor(now / periodMs) * periodMs
   - 1W：回退到本周一的 00:00 UTC（Crypto），或本周一 07:00 UTC（A 股，等同 15:00 CST）
   - 1M：回退到本月 1 日的 00:00 UTC（Crypto），或本月 1 日 07:00 UTC（A 股）
  5. 若 lastSyncTime < boundary → true（有新 K 线）
  6. 否则 → false
```

### 各周期对准边界

| 周期 | periodMs | 边界计算 | 说明 |
|------|----------|---------|------|
| 3m | 180,000 | `floor(now/180000)*180000` | UTC 对齐 |
| 15m | 900,000 | `floor(now/900000)*900000` | UTC 对齐 |
| 1h | 3,600,000 | `floor(now/3600000)*3600000` | UTC 对齐 |
| 4h | 14,400,000 | `floor(now/14400000)*14400000` | UTC 对齐 |
| 1D | 86,400,000 | `floor(now/86400000)*86400000` | UTC 对齐 |
| 1W | — | 回退到本周一 00:00 UTC | 日历感知 |
| 1M | — | 回退到本月 1 日 00:00 UTC | 日历感知 |

### 关机容错

自然支持。因为判断完全基于 `lastSyncTime < boundary`：
- 关机 2 小时后开机 → 1h K 线有 2 根新增，4h/1D 有时间推移，全部命中
- 从未同步过的周期 → `lastSyncTime === undefined` 直接返回 true

### A 股特殊处理

A 股只有 `1D, 1W, 1M` 周期，受限于交易日历和收盘时间。

**第一期简化方案**（不引入交易日历）：

| 周期 | 判断逻辑 |
|------|---------|
| **1D** | 当前时间 < 今日 `15:00 CST` → K 线未完整，跳过。否则与 Crypto 1D 逻辑一致 |
| **1W** | 使用 `getWeeklyBoundary()` 回退到本周一，加上 `closeHour/closeMinute` 条件 |
| **1M** | 使用 `getMonthlyBoundary()` 回退到本月 1 日，加上 `closeHour/closeMinute` 条件 |

不内置交易日历（需每年更新），非交易日由于 `lastSyncTime` 在上个交易日收盘后已更新，不会重复触发。

**未来增强**：当有交易日历文件时，可增加 `holidaysFile` 配置路径来精确判断。

## 配置模型扩展

`data/market-data-sync/sync.config.json`：

```jsonc
{
  "exchanges": {
    "OKX": {
      "enabled": true,
      "intervals": ["3m", "15m", "1h", "4h", "1D", "1W", "1M"],
      "symbols": "all",
      "backfill": {
        "maxConcurrent": 3
      },
      "autoSync": {
        "enabled": true,
        "minIntervalMs": {
          "3m": 1800000,    // 30 min（3m 高频但不必每次 cron 都拉）
          "15m": 900000,    // 15 min
          "1h": 900000,     // 15 min
          "4h": 900000,     // 15 min
          "1D": 900000,     // 15 min
          "1W": 3600000,    // 1 hour
          "1M": 3600000     // 1 hour
        }
      }
    },
    "TICKFLOW": {
      "enabled": true,
      "intervals": ["1D", "1W", "1M"],
      "symbols": "all",
      "backfill": {
        "maxConcurrent": 5
      },
      "autoSync": {
        "enabled": true,
        "marketType": "a-stock",
        "timezone": "Asia/Shanghai",
        "closeHour": 15,
        "closeMinute": 0
      }
    }
  }
}
```

> cron 触发频率（`*/15 * * * *`）在 PM2/crontab 中定义，不在配置中设置。`minIntervalMs` 控制的是**每个周期跳过同步的最小间隔**，而非 cron 自身的调度频率。A 股不设 `minIntervalMs`，因为收盘时间判断已天然控制了同步频率。

### 新增 TypeScript 类型

```typescript
interface AutoSyncConfig {
  enabled: boolean
  /** 各周期的最小同步间隔（ms），不设置则使用全局默认（15min）*/
  minIntervalMs?: Record<string, number>
  /** 市场类型，影响资格判断逻辑 */
  marketType?: 'crypto' | 'a-stock'
  /** A 股专用：本地时区 */
  timezone?: string
  /** A 股专用：收盘小时（本地时间） */
  closeHour?: number
  /** A 股专用：收盘分钟（本地时间） */
  closeMinute?: number
}

interface ExchangeConfig {
  // ... 现有字段 ...
  autoSync?: AutoSyncConfig
}
```

## 新增模块：sync-eligibility.ts

纯函数，无副作用，易于测试。

```typescript
/**
 * 判断指定周期当前是否需要同步。
 *
 * @param interval - K 线周期
 * @param lastSyncTime - 上次同步时间戳（ms），undefined 表示从未同步过
 * @param now - 当前时间戳
 * @param options - 可选配置
 * @returns 是否需要同步
 */
export function isSyncEligible(
  interval: string,
  lastSyncTime: number | undefined,
  now: number,
  options?: {
    minIntervalMs?: number
    marketType?: 'crypto' | 'a-stock'
    closeHour?: number
    closeMinute?: number
  },
): boolean

/**
 * 获取当前所有需要同步的周期（按周期从小到大排序）。
 *
 * @param intervals - 配置的周期列表
 * @param stateGetter - (interval) => lastSyncTime | undefined
 * @param now - 当前时间戳
 * @param optionsMap - interval → 可选项
 * @returns 排好序的 eligible 周期列表
 */
export function getEligibleIntervals(
  intervals: string[],
  stateGetter: (interval: string) => number | undefined,
  now: number,
  optionsMap?: Record<string, { minIntervalMs?: number }>,
): string[]
```

**辅助函数**：

```typescript
export function parseIntervalToMs(interval: string): number  // '3m'→180000, '1h'→3600000 ...
export function getWeeklyBoundary(now: number): number       // 本周一 00:00 UTC
export function getMonthlyBoundary(now: number): number      // 本月 1 日 00:00 UTC
```

## SyncManager 新增方法：runAuto()

```typescript
class SyncManager {
  /**
   * 自动模式：按周期顺序逐一同步。
   *
   * 流程：
   * 1. 读取各交易所配置中的 autoSync
   * 2. 对每个交易所调用 getEligibleIntervals()
   * 3. 按 3m→15m→1h→4h→1D→1W→1M 顺序，一个周期全部标的同时完成再进入下一个
   * 4. 每个周期内仍按 maxConcurrent 并行处理
   * 5. 同步完成后保存 state
   *
   * @param exchange - 可选，过滤交易所
   * @param symbols - 可选，过滤标的
   */
  async runAuto(
    exchange?: string,
    symbols?: string[],
  ): Promise<SyncReport[]>
}
```

**周期排序规则**：按 `parseIntervalToMs` 升序排列（小周期先同步，因为小周期变化更快）。

## CLI 新增 --auto 模式

```bash
# 智能同步入口（cron 使用）
node packages/market-data-sync/dist/cli.js --auto

# 可选过滤
node packages/market-data-sync/dist/cli.js --auto --exchange OKX
node packages/market-data-sync/dist/cli.js --auto --exchange OKX --symbol BTC-USDT-SWAP
```

输出格式：

```
[2026-06-10 14:15:00] 自动同步开始
[2026-06-10 14:15:00] [OKX] 3m → 跳过（距上次同步 12min < minInterval 30min）
[2026-06-10 14:15:00] [OKX] 15m → ✅ 新增 24 行
[2026-06-10 14:15:00] [OKX] 1h → 跳过（无新 K 线）
[2026-06-10 14:15:00] [OKX] 4h → ✅ 新增 1 行
[2026-06-10 14:15:00] [OKX] 1D → ✅ 新增 1 行
[2026-06-10 14:15:00] [OKX] 1W → 跳过（距上次同步不足 1h）
[2026-06-10 14:15:00] [OKX] 1M → 跳过（无新 K 线）
[2026-06-10 14:15:00] [TICKFLOW] 1D → 跳过（当前 13:15 CST，未到 15:00 收盘）
[2026-06-10 14:15:00] 自动同步完成，总耗时 3.2s
```

## 部署方案

### 方案一：PM2 Cron（推荐）

项目已有 `ecosystem.config.js`，新增一个 cron 任务：

```javascript
module.exports = {
  apps: [
    {
      name: 'market-data-sync',
      script: 'packages/market-data-sync/dist/cli.js',
      args: '--auto',
      cron_restart: '*/15 * * * *',
      autorestart: false,
      watch: false,
      log_file: 'data/market-data-sync/sync.log',
    }
  ]
}
```

### 方案二：系统 Cron（备选）

```bash
*/15 * * * * cd /path/to/trading-agents && node packages/market-data-sync/dist/cli.js --auto >> data/market-data-sync/sync.log 2>&1
```

### 未来：--daemon 模式

提供 `--daemon` 参数使进程自循环（内部 `setInterval`），摆脱 cron 依赖——但第一期不实现。

## 新增/修改文件清单

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `src/sync-eligibility.ts` | **新增** | 资格判断核心逻辑 |
| `src/sync-eligibility.test.ts` | **新增** | 边界场景测试 |
| `src/config.ts` | 修改 | 新增 AutoSyncConfig 类型与校验 |
| `src/sync-manager.ts` | 修改 | 新增 runAuto() 方法 |
| `src/cli.ts` | 修改 | 新增 --auto 参数支持 |
| `src/index.ts` | 修改 | 导出新类型 |
| `config.test.ts` | 修改 | 补充新配置项测试 |

## 非目标

- 不做实时 WebSocket 订阅（仍通过 REST API 定时拉取）
- 不做跨交易所数据校准
- 不做跨周期聚合（各周期独立拉取）
- 不做 --daemon 常驻进程模式（第一期只做 cron + --auto）
- 不做邮件/短信告警（控制台 + 日志即可）
