## Context

两个 Bug 均在 `sync-session-records` 变更合并后发现的回归问题。

### Bug 1 数据流

```
用户点击侧边栏 → Sidebar.handleItemClick → App.handleNavigate → navigate(path)
  ↓
ExchangeDetail 组件卸载 → useEffect cleanup → abort SSE
  ↓
❌ 无任何用户提示

beforeunload: 已在 ExchangeDetail 中注册，仅对浏览器刷新/关闭标签页生效
```

### Bug 2 数据流

```
用户点击"继续同步" → handleStartSync → runSyncStream({ mode: syncMode })
  ↓ syncMode = 'full' (表单值匹配 paused 记录)
  ↓
后端 run-stream → acquireLock → SyncManager.run(exchange, interval, symbols, full=true)
  ↓
syncExchange(full=true) → if (!full) → false → ❌ 跳过 hasCompletedIntervals 检查
  ↓
全量拉取所有标的，忽略 sync.state.json 中的 checkpoint
```

## Goals / Non-Goals

**Goals:**
- SPA 导航时同步进行中弹出 `confirm()` 确认对话框
- "继续同步"始终走增量路径（`mode: 'incremental'`），从 checkpoint 断点续传

**Non-Goals:**
- 不改变 `SyncManager` 后端逻辑
- 不改变 `beforeunload` 现有实现
- 不改变 UI 布局或样式

## Decisions

### 决策 1：Bug 1 修复方案

在 `App.handleNavigate` 中检查同步状态。需要将 `syncState` 从 `ExchangeDetail` 提升到 `App` 级别（或通过 context）。

**选择**：使用 `window.confirm()` 弹窗 — 简单、不需要引入新状态管理。实现方式：

1. `ExchangeDetail` 通过 `useEffect` 同步 `syncState === 'syncing'` 到一个模块级变量 `window.__syncRunning`
2. `App.handleNavigate` 检查 `window.__syncRunning`，若为 true 则 `confirm()` 确认

**备选**：React Context — 更优雅但需新增 context 文件和重构；过重。

### 决策 2：Bug 2 修复方案

**选择**：`handleStartSync` 中，`syncState === 'paused'` 时 `mode` 固定为 `'incremental'`。

```typescript
mode: syncState === 'paused' ? 'incremental' : syncMode,
```

**理由**：无论原始会话是 full 还是 incremental，续传都应走增量路径。`sync.state.json` 中已有 checkpoint 数据，增量模式自动跳过已完成标的。

## Risks

| 风险 | 缓解 |
|------|------|
| `window.__syncRunning` 全局变量被意外篡改 | 仅在组件挂载/卸载时设置，生命周期受控 |
| 全量模式暂停后的剩余标的可能也需要全量回填 | 增量模式从 checkpoint 继续 = 只拉取上次暂停后的新数据。如果暂停发生在全量回填中途，剩余标的的最后时间戳可能是 0（从未同步过），增量模式仍会全量拉取这些标的 → 实际效果等同于全量续传 |
