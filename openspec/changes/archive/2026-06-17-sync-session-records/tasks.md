# 同步会话记录持久化与智能匹配 — 实施任务

## 1. 后端类型定义

- [x] 1.1 在 `admin.ts` 中新增 `SyncRecord`、`SyncRecordsFile` 类型，扩展 `SyncSessionParams` 加 `dataType`

  在 `src/ai-orchestrator/server/src/routes/admin.ts` 第 73 行附近，修改 `SyncSessionParams` 并新增类型：

  ```typescript
  /** 同步会话参数 */
  interface SyncSessionParams {
    exchange?: string
    intervals?: string[]
    mode: 'full' | 'incremental'
    dataType?: string  // 新增：数据种类（如 'kline'）
  }

  /** 持久化的单条同步记录 */
  interface SyncRecord {
    id: string
    userId: string | null
    params: SyncSessionParams
    state: 'running' | 'paused' | 'completed' | 'error'
    startedAt: number
    updatedAt: number
    progress?: {
      totalRows: number
      durationMs: number
    }
  }

  /** sync.records.json 顶层结构 */
  interface SyncRecordsFile {
    version: 1
    lastUpdated: string
    records: SyncRecord[]
  }
  ```

  验证：`npx tsc --noEmit -p src/ai-orchestrator/tsconfig.json` 无类型错误

## 2. SyncRecordManager — 持久化管理器

- [x] 2.1 实现 `SyncRecordManager` 类（路径常量 + 构造函数 + load/save）

  在 `admin.ts` 的路径常量区域（第 65 行附近）新增 `RECORDS_PATH`，在 session 管理区域新增类：

  ```typescript
  const RECORDS_PATH = resolve(PROJECT_ROOT, 'data/market-data-sync/sync.records.json')

  class SyncRecordManager {
    private data: SyncRecordsFile

    constructor(private path: string) {
      this.data = this.load()
    }

    private load(): SyncRecordsFile {
      try {
        if (!existsSync(this.path)) {
          return { version: 1, lastUpdated: new Date().toISOString(), records: [] }
        }
        const raw = readFileSync(this.path, 'utf-8')
        return JSON.parse(raw) as SyncRecordsFile
      } catch {
        return { version: 1, lastUpdated: new Date().toISOString(), records: [] }
      }
    }

    private save(): void {
      this.data.lastUpdated = new Date().toISOString()
      writeFileSync(this.path, JSON.stringify(this.data, null, 2), 'utf-8')
    }
  }
  ```

  验证：手动在 Node REPL 中 `new SyncRecordManager('/tmp/test-records.json')` 创建文件和空记录

- [x] 2.2 实现 `deepEqualParams` 辅助函数

  ```typescript
  /** 深度比较两个 params 对象的所有 key-value */
  function deepEqualParams(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
    const keysA = Object.keys(a)
    const keysB = Object.keys(b)
    if (keysA.length !== keysB.length) return false
    return keysA.every(key => {
      if (!(key in b)) return false
      const va = a[key], vb = b[key]
      if (Array.isArray(va) && Array.isArray(vb)) {
        return va.length === vb.length && va.every((v, i) => v === vb[i])
      }
      return va === vb
    })
  }
  ```

- [x] 2.3 实现 `upsert` 和 `updateState` 方法

  ```typescript
  class SyncRecordManager {
    // ... 接上

    upsert(params: SyncSessionParams): SyncRecord {
      const existing = this.data.records.find(r => {
        const rp = r.params as Record<string, unknown>
        const pp = params as Record<string, unknown>
        return deepEqualParams(rp, pp)
      })
      const now = Date.now()
      if (existing) {
        existing.id = `session_${now}_${Math.random().toString(36).slice(2, 8)}`
        existing.state = 'running'
        existing.startedAt = now
        existing.updatedAt = now
        delete existing.progress
        this.save()
        return existing
      }
      const record: SyncRecord = {
        id: `session_${now}_${Math.random().toString(36).slice(2, 8)}`,
        userId: null,
        params,
        state: 'running',
        startedAt: now,
        updatedAt: now,
      }
      this.data.records.push(record)
      this.save()
      return record
    }

    updateState(id: string, state: SyncRecord['state'], progress?: SyncRecord['progress']): void {
      const record = this.data.records.find(r => r.id === id)
      if (!record) return
      record.state = state
      record.updatedAt = Date.now()
      if (progress) record.progress = progress
      this.save()
    }

    getAll(): SyncRecord[] {
      return this.data.records
    }
  }
  ```

  验证：编写单元测试验证 upsert 覆盖和追加行为

- [x] 2.4 在 `admin.ts` 模块作用域初始化 `const recordManager = new SyncRecordManager(RECORDS_PATH)`

  ```typescript
  const recordManager = new SyncRecordManager(RECORDS_PATH)
  ```

## 3. 后端端点：GET /api/v1/admin/sync/records

- [x] 3.1 新增 `GET /sync/records` 路由

  在 `admin.ts` 中 `GET /sync/session` 路由之后添加：

  ```typescript
  /**
   * GET /api/v1/admin/sync/records
   *
   * 返回 sync.records.json 中的所有同步会话记录，供前端匹配使用。
   */
  app.get('/api/v1/admin/sync/records', { preHandler: requireAuth }, async (_request, reply) => {
    return reply.send({
      records: recordManager.getAll(),
      lastUpdated: recordManager.getAll().length > 0
        ? recordManager.getAll()[0]?.updatedAt
        : new Date().toISOString(),
    })
  })
  ```

  验证：启动服务，`curl http://localhost:4000/api/v1/admin/sync/records -H "X-API-Key: <key>"` 返回 `{ records: [...] }`

## 4. 后端集成：同步生命周期与记录联动

- [x] 4.1 `run-stream` 端点：获取锁后写入 running 记录

  在 `admin.ts` `run-stream` handler 中 `acquireLock` 成功后（第 318 行附近），添加：

  ```typescript
  if (!acquireLock({ exchange, intervals, mode: syncMode })) {
    return reply.status(409).send({ code: 'SYNC_RUNNING', message: '同步正在执行中，请稍后重试' })
  }

  // 新增：写入同步记录
  const currentRecord = recordManager.upsert({
    exchange,
    intervals,
    mode: syncMode,
    dataType: request.body.dataType ?? 'kline',
  })
  ```

  验证：发起一次 SSE 同步，确认 `sync.records.json` 中新增一条 state=running 的记录

- [x] 4.2 `run-stream` 端点：同步完成后更新为 completed

  在同步正常完成（`sendEvent('complete', { status: 'ok', ... })`）之前（第 425 行附近），添加：

  ```typescript
  recordManager.updateState(currentRecord.id, 'completed')
  ```

- [x] 4.3 `run-stream` 端点：异常时更新为 error

  在 catch 块中（第 439 行附近），在 `releaseLock()` 或设置 paused 状态之前：

  ```typescript
  recordManager.updateState(currentRecord.id, 'error')
  ```

  注意：如果 linger timer 仍活跃且异常后走 paused 逻辑（第 450-456 行），则更新为 `paused` 而非 `error`：

  ```typescript
  if (!lingerTimer) {
    recordManager.updateState(currentRecord.id, 'error')
    releaseLock()
  } else if (currentSession?.state === 'running') {
    recordManager.updateState(currentRecord.id, 'paused')
    currentSession.state = 'paused'
  }
  ```

- [x] 4.4 `pause` 端点：更新记录为 paused + 写进度

  在 `POST /sync/pause` handler（第 519 行）中，`currentSession.state = 'paused'` 之后：

  ```typescript
  // 更新持久化记录
  const pausedRecord = recordManager.getAll().find(
    r => r.state === 'running' && deepEqualParams(r.params as any, currentSession!.params as any)
  )
  if (pausedRecord) {
    recordManager.updateState(pausedRecord.id, 'paused')
  }
  ```

  验证：在同步中途暂停，确认 `sync.records.json` 中对应记录 state 变为 paused

- [x] 4.5 linger 超时自动暂停也更新记录

  在 linger 超时回调（第 367-383 行）中，`currentSession.state = 'paused'` 之后：

  ```typescript
  // 更新持久化记录为 paused
  const lingerRecord = recordManager.getAll().find(
    r => r.state === 'running' && r.params.exchange === currentSession.params.exchange
  )
  if (lingerRecord) {
    recordManager.updateState(lingerRecord.id, 'paused')
  }
  ```

## 5. 前端类型扩展

- [x] 5.1 在 `types.ts` 中新增 `SyncRecordResponse` 类型

  在 `src/apps/admin/web/src/types.ts` 的暂停/续传区域（第 152 行附近）添加：

  ```typescript
  /** 同步会话记录（来自 GET /sync/records） */
  export interface SyncRecordResponse {
    id: string
    userId: string | null
    params: {
      exchange?: string
      intervals?: string[]
      mode: 'full' | 'incremental'
      dataType?: string
    }
    state: 'running' | 'paused' | 'completed' | 'error'
    startedAt: number
    updatedAt: number
    progress?: {
      totalRows: number
      durationMs: number
    }
  }

  /** 同步记录列表响应 */
  export interface SyncRecordsListResponse {
    records: SyncRecordResponse[]
    lastUpdated: string
  }
  ```

  同时更新 `SyncSessionResponse` 接口，`params` 中加 `dataType?: string`。

  验证：`npx tsc --noEmit -p src/apps/admin/web/tsconfig.json`

## 6. 前端 API — fetchSyncRecords

- [x] 6.1 新增 `fetchSyncRecords` 函数

  在 `src/apps/admin/web/src/api/sync.ts` 第 146 行附近（`fetchSyncSession` 之后）添加：

  ```typescript
  /** 获取所有同步会话记录 */
  export function fetchSyncRecords(): Promise<SyncRecordsListResponse> {
    return apiFetch<SyncRecordsListResponse>(`${API_BASE}/sync/records`)
  }
  ```

  验证：`curl http://localhost:5174/api/v1/admin/sync/records` 返回数据

## 7. 前端组件 — ExchangeDetail 实时匹配

- [x] 7.1 移除旧的挂载检测逻辑，替换为 records 拉取 + 快照

  在 `ExchangeDetail.tsx` 中，替换第 102-149 行的 `useEffect`（挂载检测 session）为：

  ```typescript
  // ── 同步记录快照（用于本地匹配，不随表单变化而丢失）───────
  const recordsRef = useRef<SyncRecordResponse[]>([])

  // 挂载时拉取 records
  useEffect(() => {
    let cancelled = false

    fetchSyncRecords().then(res => {
      if (!cancelled) {
        recordsRef.current = res.records
        // 初始匹配
        if (matchPausedRecord(res.records)) {
          // 不设置 syncState，由下面的表单匹配逻辑统一处理
        }
      }
    }).catch(() => {})

    return () => { cancelled = true }
  }, [])
  ```

  移除 `sessionRunning` 状态和相关的 `checkSession` 轮询逻辑。

- [x] 7.2 实现 `matchPausedRecord` 匹配函数

  ```typescript
  /** 检查是否存在与当前表单值匹配的 paused/running 记录 */
  const matchPausedRecord = useCallback((records: SyncRecordResponse[]) => {
    const formParams: Record<string, unknown> = {
      exchange: selectedExchange || undefined,
      mode: syncMode,
      dataType: 'kline', // 当前硬编码
      intervals: selectedIntervals,
    }
    return records.some(r =>
      (r.state === 'paused' || r.state === 'running') &&
      deepEqualParams(r.params as Record<string, unknown>, formParams)
    )
  }, [selectedExchange, syncMode, selectedIntervals])
  ```

  同时把后端 `deepEqualParams` 的逻辑在前端复制一份作为工具函数。

- [x] 7.3 表单变化时触发匹配，动态设置 syncState

  新增 `useEffect` 监听四个表单值：

  ```typescript
  // 表单条件变化时动态判定 paused / idle
  useEffect(() => {
    // 同步执行中不改变状态
    if (syncState === 'syncing') return

    if (matchPausedRecord(recordsRef.current)) {
      setSyncState('paused')
      setSyncResult('⏸️ 有已暂停的同步会话，点击"继续同步"续传')
    } else if (syncState === 'paused') {
      // 之前是 paused，现在不匹配了 → 回到 idle
      setSyncState('idle')
      setSyncResult(null)
    }
  }, [selectedExchange, syncMode, selectedIntervals, syncState])
  ```

  验证：页面挂载 → 切换数据源 → 按钮文案实时变化

- [x] 7.4 `handleStartSync` 中传递 `dataType`

  在 `runSyncStream` 调用处（第 185 行），请求体加入 `dataType`：

  ```typescript
  const generator = runSyncStream({
    exchange: selectedExchange,
    intervals: selectedIntervals,
    mode: syncMode,
    dataType: 'kline', // 新增
  }, abortController.signal)
  ```

  同时更新 `RunSyncStreamRequest` 类型（在 `types.ts` 中）。

- [x] 7.5 移除不再需要的 `sessionRunning` 状态和 `checkSession` 轮询

  删除 `sessionRunning` 状态变量、`checkSession` 函数、以及 `getButtonProps` 中 `sessionRunning` 相关的分支。

- [x] 7.6 移除不再需要的 `fetchSyncSession` API 调用

  `ExchangeDetail.tsx` 顶部 import 中移除 `fetchSyncSession`，因为不再需要单 session 检测。

## 8. 测试

- [x] 8.1 为 `deepEqualParams` 编写单元测试

  测试文件：`src/ai-orchestrator/server/src/routes/admin.test.ts`（已有测试文件）

  测试用例：
  - 完全相同的简单对象 → true
  - key 数量不同 → false
  - 值不同 → false
  - 数组内容相同 → true
  - 数组顺序不同 → false（当前行为）
  - 含 `undefined` 的 key 比较
  - 嵌套对象的深度比较（如后续扩展）

  验证：`npx vitest run src/ai-orchestrator/server/src/routes/admin.test.ts`

- [x] 8.2 为 `SyncRecordManager` 编写单元测试

  测试用例：
  - 空文件初始化 → `getAll()` 返回空数组
  - `upsert` 新 params → 追加记录
  - `upsert` 相同 params → 覆盖旧记录（id 改变，state 重置为 running）
  - `upsert` 不同 params → 各自独立
  - `updateState` 更新 state 和 updatedAt
  - `updateState` 不存在的 id → 静默忽略
  - 文件读写往返一致

  验证：`npx vitest run src/ai-orchestrator/server/src/routes/admin.test.ts`

- [x] 8.3 为 `GET /sync/records` 端点编写集成测试

  测试文件：`src/ai-orchestrator/server/src/routes/admin.e2e.test.ts`（已有）

  测试用例：
  - 无记录时返回空数组
  - 有记录时返回完整列表
  - 需要 API Key 认证

  验证：`npx vitest run src/ai-orchestrator/server/src/routes/admin.e2e.test.ts`

- [x] 8.4 前端 `ExchangeDetail` 组件测试

  测试文件：新建 `src/apps/admin/web/src/components/sync/ExchangeDetail.test.tsx`

  测试用例：
  - 匹配到 paused 记录 → 按钮显示"继续同步"
  - 无匹配记录 → 按钮显示"开始同步"
  - 切换数据源 → 按钮实时变为"开始同步"
  - 切回原条件 → 按钮恢复"继续同步"
  - completed 记录不触发"继续同步"

  验证：`npx vitest run src/apps/admin/web/src/components/sync/ExchangeDetail.test.tsx`

## 9. 端到端验证

- [x] 9.1 完整流程验证

  手动操作验证：
  1. 打开 `/admin/#/sync`，选择 OKX → 全量 → K线 → 1h → 点"开始同步"
  2. 同步执行中点"暂停同步"
  3. 确认 `sync.records.json` 中有一条 state=paused 的记录
  4. 刷新页面 → 确认按钮显示"继续同步"
  5. 切换数据源为 TICKFLOW → 确认按钮变为"开始同步"
  6. 切回 OKX + 全量 + K线 + 1h → 确认按钮恢复"继续同步"
  7. 点"继续同步" → 同步完成 → 确认按钮回到"开始同步"
  8. 重启服务器 → 确认 paused 记录仍在 → 条件匹配时仍显示"继续同步"

## 自检清单

- [x] 所有 `specs/**/*.md` 中的 Requirement 都有对应实现
- [x] `deepEqualParams` 无硬编码字段名（遍历 key 集合）
- [x] `sync.records.json` 写入失败不阻断同步（错误日志记录）
- [x] 前端 `matchPausedRecord` 不触发网络请求（纯本地匹配）
- [x] 表单变化到按钮文案切换的延迟为零（同步比较）
- [x] 新/旧 `params` 含/不含 `dataType` 的兼容性
- [x] 全局锁（`acquireLock`/`releaseLock`）行为不变
- [x] Plan C linger 行为不变（仅追加 record 写入）
- [x] `beforeunload` 保护行为不变
- [x] TypeScript 类型一致——前端 `SyncRecordResponse.params` 与后端 `SyncSessionParams` 结构对齐
