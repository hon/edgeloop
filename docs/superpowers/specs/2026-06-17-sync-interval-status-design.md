# 同步周期状态展示 — 管理员数据同步页面增强

**日期**: 2026-06-17
**状态**: 草稿

---

## 1. 背景与动机

当前管理员数据同步页面（`/admin/#/overview`）对每个数据源显示"周期：3"，
仅有一个数字计数，用户无法知道具体有哪些周期已同步、各周期的同步状态如何。

目标：让用户在 overview 页能直接看到每个数据源的已同步/未同步周期列表，
点击周期可查看该周期的详细同步状态；sync 详情页在用户选定条件后也能预览同步历史。

---

## 2. 功能范围

### 2.1 Overview 页面（`SyncOverview.tsx`）

- "周期" → "已同步"，显示具体周期名称（如 `3m, 15m, 1D`），时间从低到高排序
- 已同步周期：蓝色可点击标签
- 未同步周期（在配置中但无 session 数据）：灰色禁用标签
- 聚合视图（未选中周期）：显示标的、行数、最近同步
- 单周期视图（点击已同步周期）：显示该周期的标的、待同步、行数、最近同步
- 再次点击已选中周期：回到聚合视图
- **聚合视图不显示"待同步"**，仅在选中具体周期时显示

### 2.2 Sync 详情页（`ExchangeDetail.tsx`，路由 `/admin/#/sync`）

- 在「同步配置」面板和「同步日志」面板之间，新增「同步状态」预览面板
- 用户选择数据源 + 时间周期后，自动拉取 `fetchExchangeStatus` 显示该周期同步状态
- 展示：标的、待同步、行数、最近同步
- 未选数据源或未选周期 → 不显示预览面板
- 该周期从未同步过 → 显示"该周期尚未同步"

---

## 3. 类型扩展

### 3.1 `ExchangeSyncSummary`（`types.ts`）

```typescript
interface ExchangeSyncSummary {
  exchange: string
  symbolCount: number
  intervalCount: number
  totalRows: number
  lastSyncTime: string | null
  lastDataTime: number | null
  // ── 新增 ──
  intervals: IntervalSyncStatus[]        // 已同步周期的详情列表
  configuredIntervals: string[]          // 配置文件中启用的全部周期（含未同步的）
}
```

### 3.2 `IntervalSyncStatus`（`types.ts`）

```typescript
interface IntervalSyncStatus {
  interval: string
  symbolCount: number
  totalRows: number
  lastSyncTime: string | null
  lastTimestamp: number
  // ── 新增 ──
  estimatedMissingBars: number           // 自上次同步后预估缺失的 K 线根数
}
```

### 3.3 `estimatedMissingBars` 计算

```
estimatedMissingBars = max(0, floor((now - lastTimestamp) / 周期毫秒数))
```

- `now` 为当前 Unix 毫秒时间戳
- `lastTimestamp` 为该周期所有标的中最新 K 线的时间戳
- 结果为该周期"落后"多少根 K 线（如日线差 2 天 → 2）
- **与标的数量无关**：1 个标的缺 2 根和 380 个标的各缺 2 根，该值都是 2

### 3.4 `dataType` 命名

当前 `dataType` 是泛型 `string`，值为 `'kline'`，后续扩展 `'fundamental'`、`'financial'` 等无需改动类型定义。

---

## 4. 后端接口变更

### 4.1 `GET /api/v1/admin/sync/status`

- `aggregateExchangeStatus()` 增加：
  - `intervals`: 从 session state 聚合各周期详情（复用现有 `aggregateIntervalStatus` 逻辑）
  - `configuredIntervals`: 从 `sync.config.json` 读取该 exchange 的 `intervals` 配置

### 4.2 `GET /api/v1/admin/sync/status/:exchange`

- `aggregateIntervalStatus()` 增加 `estimatedMissingBars` 字段

### 4.3 兼容性

所有旧字段保持原样，新字段为纯附加。已有前端不消费新字段，不受影响。

---

## 5. 前端实现

### 5.1 周期排序

```typescript
function intervalToMs(interval: string): number {
  const m = interval.match(/^(\d+)([smhdwM])$/)
  if (!m) return 0
  const num = parseInt(m[1], 10)
  switch (m[2]) {
    case 's': return num * 1000
    case 'm': return num * 60_000
    case 'h': return num * 3_600_000
    case 'd': case 'D': return num * 86_400_000
    case 'w': case 'W': return num * 604_800_000
    case 'M': return num * 2_592_000_000
    default: return 0
  }
}

function sortIntervals(i: string[]): string[] {
  return [...i].sort((a, b) => intervalToMs(a) - intervalToMs(b))
}
```

### 5.2 周期标签条

- 在 `SyncOverview.tsx` 内定义为内部组件（不单独抽文件）
- 已同步：蓝色背景、可点击、选中态高亮
- 未同步：灰色背景、`cursor: not-allowed`、不可点击
- 排序展示

### 5.3 Overview 状态管理

- 新增 state：`selectedInterval: string | null`
- 聚合视图（`selectedInterval === null`）：
  - 显示：标的（总）、行数（总）、最近同步（最新）
  - 不显示待同步
- 单周期视图（`selectedInterval = '3m'`）：
  - 从 `ex.intervals.find(i => i.interval === selectedInterval)` 取数据
- 点击已选中周期 → `setSelectedInterval(null)`

### 5.4 Sync 详情页预览

- 新增 state：`previewData: IntervalSyncStatus | null`
- 触发：`useEffect` 监听 `selectedExchange` + `selectedIntervals`
- 调用：`fetchExchangeStatus(selectedExchange)` → 按 `selectedIntervals[0]` 匹配
- 展示到「同步配置」面板和「同步日志」面板之间

---

## 6. 测试策略

| 层 | 测试内容 |
|----|---------|
| 后端单元 | `aggregateExchangeStatus` 返回 `intervals`、`configuredIntervals`；`estimatedMissingBars` 正确 |
| 前端组件 | `SyncOverview`：标签渲染、点击切换、聚合/单周期数据正确、未同步灰显 |
| 集成 | `GET /sync/status` 返回新字段；`GET /sync/status/:exchange` 含 `estimatedMissingBars` |
| Mock | `handlers.ts` 的 mock 响应增加新字段 |

---

## 7. 不影响

- 快速同步面板（`SyncOverview` 中的手动同步）
- 同步日志面板（`ExchangeDetail` 中的 SSE 流）
- 同步配置页面（`SyncConfig.tsx`）
- 同步执行流程（`admin.ts` 中的 `run` / `run-stream` 端点）
