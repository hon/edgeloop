## Context

Admin 后台目前使用 React state 做页面切换，URL 永不变化；同步页面按钮只有"开始/禁用"二态；SSE 断开后同步继续运行但不留 checkpoint；缺乏暂停/恢复的用户交互能力。

相关模块：
- **前端**: `src/apps/admin/web/src/` — App.tsx 路由、ExchangeDetail 同步面板、api/sync.ts API 层
- **后端**: `src/ai-orchestrator/server/src/routes/admin.ts` — sync/run-stream 等路由
- **引擎**: `src/data-storage/sync-engine/src/sync-manager.ts` — SyncManager 执行同步

## Goals / Non-Goals

**Goals:**
- URL 随页面切换（HashRouter 格式 `/#/sync`、`/#/config` 等）
- 同步按钮三态状态机：开始 → 暂停 → 继续 → ...
- 同步进行中时 beforeunload 保护
- 后端 Session 管理，支持暂停/续传和断线自动保存 checkpoint

**Non-Goals:**
- 不支持 BrowserRouter（HashRouter 足够，无需服务端 fallback）
- 不支持同一时间多个并发同步（单一 session 锁）
- 不修改 `sync-manager.ts` 的 run/runAuto 接口签名（仅增加可选 AbortSignal）
- 不修改 SyncOverview 页面的简单同步按钮

## Decisions

### DR-1: HashRouter 而非 BrowserRouter

| 选项 | 理由 |
|------|------|
| ✅ **HashRouter** | 无需服务端配置 fallback；URL 格式 `/admin/#/sync` 对 admin 应用足够清晰；改动最小 |
| ❌ BrowserRouter | 需要 Fastify 服务端加 historyApiFallback；当前 vite base 为 `/admin/`，与 BrowserRouter 结合需额外配置 |

### DR-2: Session 对象替代简单布尔锁

将 `isRunning: boolean` 替换为 `SyncSession` 对象，包含 params、state、AbortController。理由：
- 需要区分 `running` / `paused` 两种状态
- 需要保存当前 session 的 params 供"续传"检测
- 需要 AbortController 通知 SyncManager 优雅停止

### DR-3: SyncManager 通过 AbortSignal 优雅停止

不在 `admin.ts` 中直接 kill 进程或 throw 异常。SyncManager 的循环（每批标的之间）检查 `signal.aborted`，检测到后 break 循环、保存 checkpoint。理由：
- 避免数据损坏（插入一半的批次）
- 已有的 `state.save()` 在每批后调用，天然适合"安全边界"

### DR-4: SSE 断线 linger 30s

断开后不立即停同步，给客户端 30s 重连窗口。超时后通过 AbortController 停止并保存 checkpoint。理由：
- 用户可能在短暂网络波动后回来（刷新页面等情况）
- 30s 足以完成页面重建

### DR-5: Session 不持久化到磁盘

当前 session 信息（是否正在同步、参数）仅在内存中存留。服务重启后 session 丢失。但 checkpoint 数据保存在 `sync.state.json` 中，重启后用户仍可通过"开始新同步"自然触发断点续传（引擎会自动跳过已完成的标的）。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 多标签页冲突：两个标签页各自调 run-stream，后端只有一个 session | 保留 409 冲突响应；第二个标签页显示"已有同步在运行" |
| Linger 定时器竞态：新的 run-stream 请求恰好发生在 linger 释放锁之前 | 在新的 run-stream 中先检查是否有 `paused` 状态的 session，若有则直接复用而非创建新 session |
| SyncManager 检查 `signal.aborted` 的粒度不够细 | 在每批标的循环和 syncSymbol 的每次 API 调用前检查；大致的延迟 = 一批标的的处理时间（通常 < 几秒） |
| pause API 调用时 SyncManager 执行到一半（正在 syncSymbol 内部的 while 循环）| 由于 syncSymbol 内部会在每次 fetch 前检查 aborted，最多等一次 API 调用完成 |
