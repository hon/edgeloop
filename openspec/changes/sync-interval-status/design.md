## Context

当前管理员数据同步总览页（`SyncOverview.tsx`）通过 `GET /sync/status` 获取各数据源摘要，其中 `intervalCount` 仅返回数字（如 `3`）。用户无法直观了解每个数据源同步了哪些周期（3m? 15m? 1D?）及各周期的详细状态。

同步详情页（`ExchangeDetail.tsx`）已有 `fetchExchangeStatus` 接口返回按周期维度的数据（`IntervalSyncStatus[]`），但该数据未在任何 UI 中做前置展示——用户必须先点"开始同步"才能看到同步进度，缺少"先看一眼当前状态再决定是否同步"的能力。

## Goals / Non-Goals

**Goals:**
- Overview 卡片：周期从数字改为可点击周期标签，支持聚合/单周期视图切换
- Sync 详情页：选择条件后在配置面板下方自动预览同步状态
- 新增 `estimatedMissingBars` 字段，让管理员直观了解数据"落后"程度
- 后端 API 扩展纯增字段，向后兼容

**Non-Goals:**
- 不修改同步执行流程（run / run-stream）
- 不修改同步配置页（SyncConfig）
- 不修改同步日志页（SyncLogs）
- 不修改快速同步面板
- 不实现历史趋势图或数据可视化
- 不实现 WebSocket 实时推送

## Decisions

### D1: 周期排序算法 — 前端解析 `intervalToMs` + 原生 sort

将周期字符串（`3m`、`1h`、`1D`）解析为毫秒再排序。已存在相同逻辑在 `tickflow-adapter.ts` 中，但那是 sync-engine 内部实现不对外暴露。前端层面独立实现，避免跨层耦合。

```typescript
function intervalToMs(interval: string): number {
  const m = interval.match(/^(\d+)([smhdWM])$/)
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
```

备选方案：后端排好序返回 → 拒绝。排序是展示层逻辑，不应渗入数据层。

### D2: 周期标签条 — 组件内联，不单独抽文件

Overview 和 ExchangeDetail 虽都需展示周期状态，但布局差异大（一个在卡片内做 tags + 统计切换，一个在预览面板做纯展示），过早抽象反而增加耦合。在各自文件中内联渲染，保持边界清晰。

### D3: Overview 状态管理 — 单 state 变量 `selectedInterval: string | null`

```
selectedInterval === null → 聚合视图（标的/行数/最近同步，不显示待同步）
selectedInterval === '3m' → 单周期视图（从 ex.intervals 中匹配对应条目）
```

备选方案：URL query param → 拒绝。URL 持久化会增加无意义的浏览器历史。

### D4: Sync 详情页预览触发 — useEffect 监听表单状态

```typescript
useEffect(() => {
  if (!selectedExchange || selectedIntervals.length === 0) {
    setPreviewData(null)
    return
  }
  fetchExchangeStatus(selectedExchange).then(res => {
    const matched = res.intervals.find(i => i.interval === selectedIntervals[0])
    setPreviewData(matched ?? null)
  })
}, [selectedExchange, selectedIntervals])
```

备选方案：手动按钮触发 → 拒绝。增加步骤违背"自然感知"设计目标。

### D5: `estimatedMissingBars` 计算位置 — 后端

选择在后端 `aggregateIntervalStatus` 中计算而非前端，理由：
1. `lastTimestamp` 是聚合逻辑的结果，与 `now` 做差运算最简单
2. 多消费者（overview + sync 详情页）复用同一字段
3. 未来如果要改为基于交易日历的精确计算，集中修改一处

```typescript
estimatedMissingBars = Math.max(0, Math.floor((Date.now() - lastTimestamp) / intervalMs))
```

### D6: 聚合视图不显示 `estimatedMissingBars`

不同周期的 `estimatedMissingBars` 语义不同（表示各自周期缺失的 K 线根数），简单求和无法提供有意义的"总落后"信号。仅在选中具体周期时展示此字段，保持信息清晰。

## Risks / Trade-offs

- **[R]** `estimatedMissingBars` 基于 `lastTimestamp` 而非交易日历 → **[M]** 前端用 `≈` 前缀标注为预估值，与设计文档中的 `≈` 符号一致
- **[R]** `GET /sync/status` 响应体变大（多了 `intervals[]` 数组）→ **[M]** 数据源数量和周期种类有限，实际增量 < 2KB，可忽略
- **[R]** `configuredIntervals` 依赖 `sync.config.json` 读取 → **[M]** 该配置文件已在 admin.ts 启动时加载，增加一次 `loadConfig` 调用开销可忽略
- **[R]** Sync 详情页预览在周期切换和无数据时需正确处理边界 → **[M]** null guard + 明确文案："该周期尚未同步"
