## 1. 后端 — SyncManager 增加 AbortSignal 支持

- [x] 1.1 SyncManager 构造函数增加可选 `abortSignal?: AbortSignal` 参数
- [x] 1.2 在 `syncExchange()` 的每批循环开始前检查 `this.abortSignal?.aborted`
- [x] 1.3 在 `syncExchangeBatch()` 的循环中同样增加 abort 检查
- [x] 1.4 TypeScript 编译通过 + 运行 sync-engine 测试通过

## 2. 后端 — admin.ts Session 管理 + 新增 API

- [x] 2.1 将 `isRunning: boolean` 替换为 `SyncSession` 接口（含 id/params/state/abortController）
- [x] 2.2 实现 `acquireLock(params)` / `releaseLock()` — 基于 session state 判断
- [x] 2.3 修改 `run-stream` 端点：传递 AbortSignal；close 事件中启动 30s linger 定时器
- [x] 2.4 修改 `run` 和 `run-auto` 端点适配新的 acquireLock 签名
- [x] 2.5 新增 `POST /api/v1/admin/sync/pause` 端点
- [x] 2.6 新增 `GET /api/v1/admin/sync/session` 端点
- [x] 2.7 TypeScript 编译通过 + 运行 admin 测试通过

## 3. 前端 — react-router-dom URL 路由

- [x] 3.1 安装 react-router-dom 依赖
- [x] 3.2 更新 `menu-config.ts`：新增 `path` 字段和 `PATH_TO_PAGE` 映射
- [x] 3.3 修改 `main.tsx`：包裹 `<HashRouter>`
- [x] 3.4 重写 `App.tsx`：使用 `useLocation`/`useNavigate` 驱动路由
- [x] 3.5 运行测试 + 构建验证通过

## 4. 前端 — API 层新增 pause/session 调用

- [x] 4.1 `types.ts`：新增 `PauseSyncResponse` 和 `SyncSessionResponse` 类型
- [x] 4.2 `sync.ts`：新增 `pauseSync()` 和 `fetchSyncSession()` 函数
- [x] 4.3 TypeScript 编译通过

## 5. 前端 — ExchangeDetail 同步按钮状态机

- [x] 5.1 扩展 `SyncState` 为 `'idle' | 'syncing' | 'paused' | 'completed' | 'error'`
- [x] 5.2 实现挂载时 session 检测并自动回填参数
- [x] 5.3 实现 `handlePauseSync` 处理函数（abort SSE + 调 pause API）
- [x] 5.4 修改按钮渲染：根据 syncState 显示不同文字/颜色/行为
- [x] 5.5 添加 beforeunload 保护
- [x] 5.6 TypeScript 编译通过 + 运行测试通过

## 6. 更新测试适配路由

- [x] 6.1 更新 `App.test.tsx` 包裹 HashRouter
- [x] 6.2 运行全量测试通过 + 构建验证

## 7. 端到端验证

- [x] 7.1 验证 URL 路由：各页面 URL 正确变化
- [x] 7.2 验证同步按钮状态机：开始→暂停→继续→暂停 循环
- [x] 7.3 验证 beforeunload：同步中刷新弹窗
- [x] 7.4 验证断线续传：关闭页面后回来恢复 session
