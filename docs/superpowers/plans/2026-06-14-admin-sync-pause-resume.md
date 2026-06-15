# Admin 同步暂停/续传 + URL 路由实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 Admin 后台添加 URL 路由、同步按钮状态机（开始→暂停→继续）、beforeunload 保护、断点续传功能

**架构:** 前端引入 react-router-dom (HashRouter) 实现页面级 URL 路由；后端替换简单 `isRunning` 锁为 `SyncSession` 对象，支持暂停/恢复和 SSE 断线自动保存 checkpoint。SyncManager 增加 `AbortSignal` 参数以支持优雅取消。

**Tech Stack:** React 19, TypeScript, react-router-dom, Fastify, DuckDB

---

## 设计方案

### 后端 Session 模型

将 `admin.ts` 中的 `isRunning: boolean` 替换为 session 对象：

```typescript
interface SyncSession {
  id: string
  params: { exchange?: string; intervals?: string[]; mode: 'full' | 'incremental' }
  state: 'running' | 'paused' | 'completed'
  startedAt: number
  abortController: AbortController
}
```

### 方案 C 的 SSE 断线处理

```
SSE 断开 → 不立即停同步 → 启动 30s 等待定时器
  ├─ 30s 内新连接（相同参数）→ 取消定时器，正常响应 run-stream（已持有锁则返回 202 + sessionId）
  └─ 超时 → abort 同步 → 保存 checkpoint → 释放锁 → 标记 session 为 paused
```

### 前端状态机

```
         点击"开始同步"          点击"暂停同步"           点击"继续同步"
  idle ──────────────→ syncing ───────────────→ paused ───────────────→ syncing
                         ↑                                                      │
                         └──────────────────────────────────────────────────────┘
                                （循环，直到同步自然完成）
```

### 前端 beforeunload
仅在 `syncState === 'syncing'` 时注册。

### URL 路由
HashRouter: `http://localhost:5174/admin/#/sync`、`/admin/#/config`、`/admin/#/logs`、`/admin/#/overview`

---

### Task 1: SyncManager 增加 AbortSignal 支持

**Files:**
- Modify: `src/data-storage/sync-engine/src/sync-manager.ts`

**设计:** SyncManager 构造函数接受可选的 `signal?: AbortSignal`。在 `syncExchange()` 的每批标的处理前检查 `signal.aborted`，在 `syncSymbol()` 的每次 API 调用前检查。abort 时不抛异常，而是直接返回已处理完的部分结果。

- [ ] **Step 1: 修改 SyncManager 构造函数**

在 `SyncManager` 类中添加 `abortSignal` 私有字段：

```typescript
export class SyncManager {
  constructor(
    private config: SyncConfig,
    private state: SyncStateManager,
    private db: DuckDBWriter,
    private onLog?: (line: string) => void,
    private abortSignal?: AbortSignal,  // 新增
  ) {}
```

- [ ] **Step 2: 在 syncExchange 的每批循环中检查 abort**

在 `syncExchange()` 的 `for (let i = 0; i < totalSymbols; i += maxConcurrent)` 循环中，每次迭代开始前检查：

```typescript
for (let i = 0; i < totalSymbols; i += maxConcurrent) {
  if (this.abortSignal?.aborted) {
    this.log(`[${exName}] 同步被暂停，已处理 ${i}/${totalSymbols} 个标的`)
    break
  }
  // ... existing batch logic
  this.state.save()
  // ...
}
```

- [ ] **Step 3: 在 syncExchangeBatch 的循环中同样增加检查**

在 `syncExchangeBatch()` 的 `for (let i = 0; i < symbols.length; i += batchSize)` 循环中：

```typescript
for (let i = 0; i < symbols.length; i += batchSize) {
  if (this.abortSignal?.aborted) {
    this.log(`[${exName}] 批量同步被暂停，已处理 ${i}/${symbols.length} 个标的`)
    break
  }
  // ... existing logic
}
```

- [ ] **Step 4: 验证 TypeScript 编译通过**

```bash
cd /Users/hon/dad/work/ai-coding/trading-agents && npx tsc --noEmit --pretty 2>&1 | tail -20
```
Expected: 无类型错误（SyncManager 构造函数新增可选参数，不破坏现有调用方）。

- [ ] **Step 5: 运行 sync-engine 测试**

```bash
cd /Users/hon/dad/work/ai-coding/trading-agents && npx vitest run src/data-storage/sync-engine/ 2>&1 | tail -20
```
Expected: 全部测试通过。

- [ ] **Step 6: Commit**

```bash
git add src/data-storage/sync-engine/src/sync-manager.ts
git commit -m "feat(sync-engine): SyncManager 增加 AbortSignal 支持优雅暂停"
```

---

### Task 2: 后端 admin.ts — 引入 Session 管理 + 新增 Pause/Session API

**Files:**
- Modify: `src/ai-orchestrator/server/src/routes/admin.ts`

**设计:** 
- 将模块级 `isRunning` 布尔变量替换为 `currentSession: SyncSession | null`
- 新增 `POST /api/v1/admin/sync/pause` 端点
- 新增 `GET /api/v1/admin/sync/session` 端点
- 修改 `run-stream` 端点：传递 AbortSignal 给 SyncManager；在 close 事件中启动 30s linger 定时器
- `run-auto` 端点同样检查 session 锁

- [ ] **Step 1: 在 admin.ts 顶部添加 Session 类型和变量**

替换 `let isRunning = false` 和相关函数为：

```typescript
// ─── Session 管理 ────────────────────────────────────────

interface SyncSession {
  id: string
  params: {
    exchange?: string
    intervals?: string[]
    mode: 'full' | 'incremental'
  }
  state: 'running' | 'paused' | 'completed'
  startedAt: number
  abortController: AbortController
}

let currentSession: SyncSession | null = null
let lingerTimer: ReturnType<typeof setTimeout> | null = null

function acquireLock(params: SyncSession['params']): boolean {
  if (currentSession && currentSession.state === 'running') return false
  currentSession = {
    id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    params,
    state: 'running',
    startedAt: Date.now(),
    abortController: new AbortController(),
  }
  return true
}

function releaseLock(): void {
  if (lingerTimer) {
    clearTimeout(lingerTimer)
    lingerTimer = null
  }
  currentSession = null
}
```

- [ ] **Step 2: 在 close 事件中添加 linger 定时器**

修改 `run-stream` 处理器中的 `reply.raw.on('close')`：

```typescript
reply.raw.on('close', () => {
  clientConnected = false
  clearInterval(keepaliveTimer)

  // Plan C: 连接断开后等待 30s，超时则暂停同步
  const savedSession = currentSession
  if (savedSession && savedSession.state === 'running') {
    lingerTimer = setTimeout(() => {
      if (currentSession === savedSession && currentSession?.state === 'running') {
        currentSession.abortController.abort()
        try {
          state.save()  // 保存当前 checkpoint
        } catch { /* 忽略 */ }
        currentSession.state = 'paused'
        currentSession.abortController = new AbortController() // 重置供下次使用
        releaseLockInternal()
      }
      lingerTimer = null
    }, 30_000)
  }
})

function releaseLockInternal(): void {
  currentSession = null
}
```

注意：需要将 `state` 变量提升到闭包可访问的范围，或者从 session 对象访问。

Wait, `state` is local to the try block. I need to save it at session level. Let me adjust:

Actually, let me reconsider. The `state` (SyncStateManager) is created inside the try block. For the linger timer cleanup, I need to store the state reference somewhere accessible. Let me add it to the session object:

```typescript
interface SyncSession {
  // ... existing
  stateManager?: SyncStateManager  // 在 try 块中赋值，供 linger 清理使用
  dbWriter?: DuckDBWriter
}
```

- [ ] **Step 3: 修改 `run-stream` 处理器 — 传递 AbortSignal**

在 `run-stream` 处理器中：

```typescript
// 1. acquireLock 改为接收 params
const { exchange, intervals, symbols, mode } = request.body
if (!acquireLock({ exchange, intervals, mode })) {
  return reply.status(409).send({
    code: 'SYNC_RUNNING',
    message: '同步正在执行中，请稍后重试',
  })
}

// 2. 保存 stateManager 引用到 session
currentSession!.stateManager = state

// 3. 创建 SyncManager 时传入 signal
const manager = new SyncManager(config, state, db, sendLog, currentSession!.abortController.signal)
```

- [ ] **Step 4: 添加 `POST /api/v1/admin/sync/pause` 端点**

```typescript
/**
 * POST /api/v1/admin/sync/pause
 *
 * 暂停当前正在运行的同步。保存 checkpoint 后释放锁。
 */
app.post('/api/v1/admin/sync/pause', { preHandler: requireAuth }, async (_request, reply) => {
  if (!currentSession || currentSession.state !== 'running') {
    return reply.status(400).send({
      code: 'NO_RUNNING_SYNC',
      message: '当前没有正在执行的同步',
    })
  }

  // 中止同步
  currentSession.abortController.abort()

  // 保存 checkpoint — SyncManager 的 finally 中会调用 state.save()
  // 但这里需要确保有 stateManager 引用
  try {
    currentSession.stateManager?.save()
  } catch { /* 忽略 */ }

  currentSession.state = 'paused'
  // 重置 AbortController（session 仍保存，供 resume 使用）
  currentSession.abortController = new AbortController()

  return reply.send({ status: 'paused', message: '同步已暂停' })
})
```

- [ ] **Step 5: 添加 `GET /api/v1/admin/sync/session` 端点**

```typescript
/**
 * GET /api/v1/admin/sync/session
 *
 * 查询当前同步会话状态。
 */
app.get('/api/v1/admin/sync/session', { preHandler: requireAuth }, async (_request, reply) => {
  if (!currentSession) {
    return reply.send({ hasSession: false })
  }

  return reply.send({
    hasSession: true,
    id: currentSession.id,
    state: currentSession.state,
    params: currentSession.params,
    startedAt: currentSession.startedAt,
  })
})
```

- [ ] **Step 6: 修复 `run` 和 `run-auto` 端点使用新的 acquireLock 签名**

在 `run` 端点中：
```typescript
const { exchange, interval, symbols, full } = request.body
if (!acquireLock({ exchange, intervals: interval ? [interval] : undefined, mode: full ? 'full' : 'incremental' })) {
  // ...409
}
```

在 `run-auto` 端点中：
```typescript
if (!acquireLock({ exchange, mode: 'incremental' })) {
  // ...409
}
```

注意：`acquireLock` 现在需要传入 params。对于 `run` 和 `run-auto`，在 finally 中也需要在 abort 后调用 `state.save()`（使用共享的 releaseLock 逻辑）。

- [ ] **Step 7: 验证 TypeScript 编译通过**

```bash
cd /Users/hon/dad/work/ai-coding/trading-agents && npx tsc --noEmit --pretty 2>&1 | tail -20
```
Expected: 无类型错误。

- [ ] **Step 8: 运行已有测试**

```bash
cd /Users/hon/dad/work/ai-coding/trading-agents && npx vitest run src/ai-orchestrator/ 2>&1 | tail -20
```
Expected: 全部通过。

- [ ] **Step 9: Commit**

```bash
git add src/ai-orchestrator/server/src/routes/admin.ts
git commit -m "feat(admin): 引入 session 管理，新增 pause/session API 和 SSE 断线自动保存"
```

---

### Task 3: 前端 — 添加 react-router-dom + URL 路由配置

**Files:**
- Modify: `src/apps/admin/web/package.json`
- Modify: `src/apps/admin/web/src/main.tsx`
- Modify: `src/apps/admin/web/src/App.tsx`
- Modify: `src/apps/admin/web/src/components/layout/Sidebar.tsx`
- Modify: `src/apps/admin/web/src/menu-config.ts`

**设计:** 使用 HashRouter，路径格式 `/admin/#/sync`、`/admin/#/config`、`/admin/#/logs`。菜单配置中为每个页面添加 `path` 字段。

- [ ] **Step 1: 安装 react-router-dom**

```bash
cd src/apps/admin/web && pnpm add react-router-dom
```

验证添加成功：
```bash
cd src/apps/admin/web && pnpm ls react-router-dom 2>&1
```

- [ ] **Step 2: 更新 menu-config.ts 添加 path 字段**

```typescript
export interface MenuItem {
  key: string
  label: string
  icon?: string
  page: string
  path: string      // 新增：对应的 URL path
  children?: MenuItem[]
}

export const MENU_CONFIG: MenuItem[] = [
  {
    key: 'data-sync',
    label: '数据同步',
    icon: '🔄',
    page: 'overview',
    path: '/overview',
    children: [
      { key: 'sync', label: '同步', icon: '🔄', page: 'sync-detail', path: '/sync' },
      { key: 'config', label: '配置', icon: '⚙️', page: 'sync-config', path: '/config' },
      { key: 'logs', label: '日志', icon: '📋', page: 'sync-logs', path: '/logs' },
    ],
  },
]

export const PAGE_TITLES: Record<string, string> = {
  'overview': '数据同步',
  'sync-detail': '同步详情',
  'sync-config': '配置管理',
  'sync-logs': '日志查看',
}

/** path → page key 映射，用于 URL 路由解析 */
export const PATH_TO_PAGE: Record<string, string> = {
  '/overview': 'overview',
  '/sync': 'sync-detail',
  '/config': 'sync-config',
  '/logs': 'sync-logs',
}
```

- [ ] **Step 3: 修改 main.tsx 包裹 HashRouter**

```typescript
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
```

- [ ] **Step 4: 重写 App.tsx 使用路由**

```typescript
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Sidebar } from './components/layout/Sidebar'
import { Header } from './components/layout/Header'
import { SyncOverview } from './components/sync/SyncOverview'
import { ExchangeDetail } from './components/sync/ExchangeDetail'
import { SyncConfig } from './components/config/SyncConfig'
import { SyncLogs } from './components/logs/SyncLogs'
import { fetchSyncHealth } from './api/sync'
import { MENU_CONFIG, PAGE_TITLES, PATH_TO_PAGE } from './menu-config'

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const currentPath = location.pathname
  const activePage = PATH_TO_PAGE[currentPath] || 'overview'
  const [healthStatus, setHealthStatus] = useState<string>()

  useEffect(() => {
    fetchSyncHealth()
      .then(res => setHealthStatus(res.status))
      .catch(() => setHealthStatus('error'))
  }, [])

  // 如果当前路径无效，重定向到 overview
  useEffect(() => {
    if (!PATH_TO_PAGE[currentPath]) {
      navigate('/overview', { replace: true })
    }
  }, [])

  const handleNavigate = (pageKey: string) => {
    // 从 MENU_CONFIG 中找到对应的 path
    for (const item of MENU_CONFIG) {
      if (item.page === pageKey) { navigate(item.path); return }
      if (item.children) {
        const child = item.children.find(c => c.page === pageKey)
        if (child) { navigate(child.path); return }
      }
    }
  }

  const renderPage = () => {
    switch (activePage) {
      case 'overview': return <SyncOverview />
      case 'sync-detail': return <ExchangeDetail />
      case 'sync-config': return <SyncConfig />
      case 'sync-logs': return <SyncLogs />
      default: return <SyncOverview />
    }
  }

  return (
    <div style={styles.layout}>
      <Sidebar
        items={MENU_CONFIG}
        activeKey={activePage}
        onNavigate={handleNavigate}
      />
      <div style={styles.main}>
        <Header
          title={PAGE_TITLES[activePage] ?? activePage}
          status={healthStatus as 'ok' | 'degraded' | 'error' | undefined}
          statusText={
            healthStatus === 'ok' ? '系统正常' :
            healthStatus === 'degraded' ? '部分降级' :
            healthStatus === 'error' ? '不可用' :
            '检测中…'
          }
        />
        <main style={styles.content}>
          {renderPage()}
        </main>
      </div>
    </div>
  )
}
```

注意：需要补充 `import { useState } from 'react'`（healthStatus 用到了 useState）。

- [ ] **Step 5: 更新 Sidebar.tsx — 使用 path 高亮**

在 `isActive` 和 `handleItemClick` 中，用 `item.path` 替代 `item.page` 来驱动导航：

```typescript
const handleItemClick = (item: MenuItem) => {
  if (item.path) onNavigate(item.page)  // page key 传给 App 的 handleNavigate
  if (item.children) toggleExpand(item.key)
}
```

Sidebar 本身不需要直接操作路由，它仍然通过 `onNavigate(pageKey)` 回调与 App 通信，由 App 的 `handleNavigate` 负责调用 `navigate(path)`。

- [ ] **Step 6: 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -20
```
Expected: 无类型错误。

- [ ] **Step 7: 运行测试**

```bash
cd src/apps/admin/web && npx vitest run 2>&1 | tail -30
```
Expected: 全部通过。注意 App.test.tsx 需要包装 HashRouter（见 Task 5）。

- [ ] **Step 8: 构建验证**

```bash
cd src/apps/admin/web && npx vite build 2>&1 | tail -10
```
Expected: 构建成功。

- [ ] **Step 9: Commit**

```bash
git add src/apps/admin/web/package.json src/apps/admin/web/pnpm-lock.yaml src/apps/admin/web/src/main.tsx src/apps/admin/web/src/App.tsx src/apps/admin/web/src/menu-config.ts
git commit -m "feat(admin): 引入 react-router-dom 实现 URL 路由导航"
```

---

### Task 4: 前端 — 更新 API 层和类型定义

**Files:**
- Modify: `src/apps/admin/web/src/api/sync.ts`
- Modify: `src/apps/admin/web/src/types.ts`

- [ ] **Step 1: types.ts 新增类型**

```typescript
// ─── 暂停/续传 ──────────────────────────────────────────

export interface PauseSyncResponse {
  status: 'paused'
  message: string
}

export interface SyncSessionResponse {
  hasSession: boolean
  id?: string
  state?: 'running' | 'paused' | 'completed'
  params?: {
    exchange?: string
    intervals?: string[]
    mode: 'full' | 'incremental'
  }
  startedAt?: number
}
```

- [ ] **Step 2: sync.ts 新增 pauseSync 和 fetchSyncSession**

```typescript
/** 暂停正在执行的同步 */
export function pauseSync(): Promise<PauseSyncResponse> {
  return apiFetch<PauseSyncResponse>(`${API_BASE}/sync/pause`, { method: 'POST' })
}

/** 查询当前同步会话状态 */
export function fetchSyncSession(): Promise<SyncSessionResponse> {
  return apiFetch<SyncSessionResponse>(`${API_BASE}/sync/session`)
}
```

- [ ] **Step 3: 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -10
```
Expected: 无类型错误。

- [ ] **Step 4: Commit**

```bash
git add src/apps/admin/web/src/api/sync.ts src/apps/admin/web/src/types.ts
git commit -m "feat(admin): 新增 pause/session API 调用和类型定义"
```

---

### Task 5: 前端 — 重写 ExchangeDetail 同步按钮状态机

**Files:**
- Modify: `src/apps/admin/web/src/components/sync/ExchangeDetail.tsx`

**设计:** 将 `SyncState` 类型从 `'idle' | 'syncing' | 'completed' | 'error'` 改为 `'idle' | 'syncing' | 'paused' | 'completed' | 'error'`。按钮行为：

| 状态 | 按钮文字 | 是否可点击 | 点击动作 |
|------|---------|-----------|---------|
| idle | 开始同步 | 是 (前提: 表单已填) | startSync() |
| syncing | 暂停同步 | 是 | pauseSync() |
| paused | 继续同步 | 是 | startSync(resume=true) |
| completed | 开始同步 | 是 | startSync() |
| error | 开始同步 | 是 | startSync() |

- [ ] **Step 1: 读取当前 ExchangeDetail.tsx 内容**

确认代码与当前仓库一致。

- [ ] **Step 2: 修改 SyncState 类型和状态迁移**

```typescript
type SyncState = 'idle' | 'syncing' | 'paused' | 'completed' | 'error'
```

修改 `syncState` 的初始值判断，增加从 session 恢复的逻辑：

```typescript
const [syncState, setSyncState] = useState<SyncState>('idle')
```

- [ ] **Step 3: 添加 session 检测 useEffect**

```typescript
// 挂载时检测是否有可续传的 session
useEffect(() => {
  fetchSyncSession().then(session => {
    if (session.hasSession && session.state === 'paused') {
      // 有暂停中的 session，询问用户是否继续
      // 但仅在参数匹配时自动恢复
      if (session.params) {
        setSelectedExchange(session.params.exchange ?? '')
        if (session.params.intervals?.length) {
          setSelectedIntervals(session.params.intervals)
        }
        setSyncMode(session.params.mode)
        setSyncState('paused')
        setSyncResult('⏸️ 有已暂停的同步会话，点击"继续同步"续传')
      }
    }
  }).catch(() => { /* 忽略 */ })
}, [])
```

- [ ] **Step 4: 添加 pause 处理函数和修改 handleStartSync**

```typescript
// 暂停同步
const handlePauseSync = useCallback(async () => {
  try {
    // 先中止前端 SSE 连接
    abortRef.current?.abort()
    abortRef.current = null
    // 调后端 pause API
    await pauseSync()
    setSyncState('paused')
    setSyncResult('⏸️ 同步已暂停，可点击"继续同步"续传')
  } catch (err) {
    setSyncResult(`❌ 暂停失败：${err instanceof Error ? err.message : '未知错误'}`)
  }
}, [])

// 修改 handleStartSync 支持 resume
const handleStartSync = useCallback(async () => {
  if (!selectedExchange || selectedIntervals.length === 0) return

  // 重置（resume 时不清除 result，保留上下文）
  if (syncState !== 'paused') {
    setLogs([])
    setSyncResult(null)
  }
  setSyncState('syncing')

  const abortController = new AbortController()
  abortRef.current = abortController

  try {
    const generator = runSyncStream({
      exchange: selectedExchange,
      intervals: selectedIntervals,
      mode: syncMode,
      // 注意：不需要 resume 参数，后端会自动从 checkpoint 恢复
    }, abortController.signal)

    // ... 其余逻辑不变
  } catch (err) {
    // ...
  }
}, [selectedExchange, selectedIntervals, syncMode, syncState])
```

- [ ] **Step 5: 修改按钮渲染**

```typescript
// 按钮文字和禁用逻辑
const getButtonProps = () => {
  switch (syncState) {
    case 'syncing':
      return { text: '⏸️ 暂停同步', disabled: false, onClick: handlePauseSync, color: '#f57c00' }
    case 'paused':
      return { text: '▶️ 继续同步', disabled: !canStart, onClick: handleStartSync, color: '#1976d2' }
    default: // idle, completed, error
      return { text: '▶️ 开始同步', disabled: !canStart, onClick: handleStartSync, color: '#1976d2' }
  }
}

// 在 JSX 中：
const btnProps = getButtonProps()
// ...
<button
  onClick={btnProps.onClick}
  disabled={btnProps.disabled}
  style={{ ...styles.btn, backgroundColor: btnProps.color }}
>
  {btnProps.text}
</button>
```

- [ ] **Step 6: 添加 beforeunload 保护**

```typescript
// 同步中时注册 beforeunload
useEffect(() => {
  if (syncState !== 'syncing') return

  const handler = (e: BeforeUnloadEvent) => {
    e.preventDefault()
    e.returnValue = '' // 触发浏览器原生确认弹窗
  }
  window.addEventListener('beforeunload', handler)
  return () => window.removeEventListener('beforeunload', handler)
}, [syncState])
```

- [ ] **Step 7: 验证 TypeScript 编译通过**

```bash
cd src/apps/admin/web && npx tsc --noEmit 2>&1 | tail -10
```
Expected: 无类型错误。

- [ ] **Step 8: 运行测试**

```bash
cd src/apps/admin/web && npx vitest run 2>&1 | tail -30
```
Expected: 全部通过。

- [ ] **Step 9: Commit**

```bash
git add src/apps/admin/web/src/components/sync/ExchangeDetail.tsx
git commit -m "feat(admin): 同步页面按钮状态机 + beforeunload + session 恢复"
```

---

### Task 6: 更新前端测试适配路由

**Files:**
- Modify: `src/apps/admin/web/src/App.test.tsx`
- (可选) Modify: `src/apps/admin/web/src/components/sync/ExchangeDetail.test.tsx`（如存在）

- [ ] **Step 1: 更新 App.test.tsx 包裹 HashRouter**

```typescript
import { HashRouter } from 'react-router-dom'

function renderApp() {
  return render(
    <HashRouter>
      <App />
    </HashRouter>
  )
}
```

所有测试用例中使用 `renderApp()` 替代 `render(<App />)`。

- [ ] **Step 2: 运行测试验证通过**

```bash
cd src/apps/admin/web && npx vitest run 2>&1 | tail -30
```
Expected: All tests passed.

- [ ] **Step 3: Commit**

```bash
git add src/apps/admin/web/src/App.test.tsx
git commit -m "test(admin): 更新 App 测试适配 HashRouter"
```

---

### Task 7: 端到端验证

- [ ] **Step 1: 启动后端服务**

```bash
# 新开终端，在项目根目录
node src/ai-orchestrator/server/dist/index.js
```
或查看 `package.json` 中的启动命令。

- [ ] **Step 2: 启动前端 dev server**

```bash
cd src/apps/admin/web && npx vite --port 5174
```

- [ ] **Step 3: 验证 URL 路由**
- 访问 `http://localhost:5174/admin/#/sync` → 显示同步详情页
- 点击"配置" → URL 变为 `http://localhost:5174/admin/#/config`
- 点击"日志" → URL 变为 `http://localhost:5174/admin/#/logs`
- 直接访问 `http://localhost:5174/admin/#/sync` → 正确渲染同步页

- [ ] **Step 4: 验证同步状态机**
- 选择数据源和周期 → 按钮显示"开始同步"
- 点击"开始同步" → 按钮变为"暂停同步"，同步任务开始
- 点击"暂停同步" → 同步停止，按钮变为"继续同步"
- 点击"继续同步" → 同步从断点续传，按钮变为"暂停同步"

- [ ] **Step 5: 验证 beforeunload**
- 同步进行中时，刷新页面 → 浏览器弹出确认弹窗
- 同步暂停时，刷新页面 → 无弹窗

- [ ] **Step 6: 验证断线续传**
- 同步进行中时，关闭标签页
- 等待 30 秒
- 重新打开页面，选择同样的参数
- 页面显示"有已暂停的同步会话"
- 点击"继续同步" → 从断点续传

- [ ] **Step 7: 运行全量测试**

```bash
cd src/apps/admin/web && npx vitest run 2>&1
```
Expected: All tests passed.

```bash
cd /Users/hon/dad/work/ai-coding/trading-agents && npx vitest run src/data-storage/sync-engine/ 2>&1
```
Expected: All tests passed.

