## Why

两个 Bug：

1. **浏览器离开无提醒**：Admin 使用 HashRouter SPA 导航，点击侧边栏触发 `navigate()` 而非实际的浏览器页面跳转。`beforeunload` 事件不会对 SPA 内部导航生效。用户同步进行中切换到其他页面时，SSE 连接被静默中止，无任何提示。

2. **"继续同步"断点续传失效**：当原始会话是"全量同步"模式时，`handleStartSync` 发送 `mode: syncMode`（即 `'full'`）。后端 `SyncManager.syncExchange()` 中 `if (!full)` 的 checkpoint 逻辑被绕过（line 254），导致已同步完成的标的被重新全量拉取。应该是：无论是全量还是增量模式开始的同步，暂停后"继续同步"都应走增量路径从 checkpoint 断点续传。

## What Changes

- **Bug 1 修复**：`App.tsx` 的 `handleNavigate` 中加入同步进行中检查，弹 `confirm()` 确认对话框。`beforeunload` 保持现有逻辑。
- **Bug 2 修复**：`ExchangeDetail.tsx` 的 `handleStartSync` 中，当 `syncState === 'paused'`（续传模式）时，强制发送 `mode: 'incremental'`，确保后端使用 checkpoint 断点续传。

## Capabilities

### Modified Capabilities

- `apps--admin--sync-page-ui`: 三态按钮的"继续同步"行为修正——续传时发送增量模式；SPA 导航加入同步进行中保护
