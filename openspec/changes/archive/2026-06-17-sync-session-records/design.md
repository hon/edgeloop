## Context

当前同步系统使用内存单例变量 `currentSession`（`admin.ts:94`）管理同步会话状态。暂停/续传依赖该变量 + Plan C linger 机制（SSE 断开后 5 秒超时自动保存）。核心问题：前端在 `ExchangeDetail` 挂载时仅做一次 session 检测，之后无论表单条件如何变化，`syncState` 始终保持 `'paused'`，按钮固定显示"继续同步"。

本次变更将同步会话元数据持久化到 `sync.records.json`，前端在表单条件变化时做实时 deepEqual 匹配，动态判定"继续"还是"新任务"。

### 约束

- DuckDB 不支持多实例并发写入，全局锁（`acquireLock`）必须保留
- 路径约定：所有同步数据文件位于 `data/market-data-sync/`（项目根目录相对路径）
- 认证：所有 `/admin/sync/*` 路由已通过 `requireAuth` 中间件保护
- 前端无路由库，状态驱动页面切换

## Goals / Non-Goals

**Goals:**
- 同步会话记录持久化到 `sync.records.json`，跨服务器重启留存
- 前端根据当前表单值实时匹配记录，动态显示"开始同步"或"继续同步"
- 匹配逻辑不写死字段名（遍历 `params` 所有 key 做 deepEqual），支持未来扩缩条件
- 相同 params 的新同步覆盖旧记录（Upsert 策略）
- 全局同步锁保持不变

**Non-Goals:**
- 多用户隔离（本次预留 `userId` 字段设计，不做实际隔离逻辑）
- 浏览器刷新/关闭确认弹窗和 Plan C 自动暂停（已有实现，本次不改）
- 数据种类的"K线数据"以外的类型扩展（前后端数据模型预留，UI 保持单选 disabled）
- `sync.records.json` 自动清理机制（方案 B 的 upsert 覆写已防止膨胀；后续可独立变更加清理按钮）
- 客户端路由改造或新 UI 框架引入

## Decisions

### 决策 1：记录持久化文件 `sync.records.json`

**选择**：新增 `data/market-data-sync/sync.records.json`，与 `sync.state.json` 同级。

**数据结构**：

```typescript
interface SyncRecord {
  id: string                           // 唯一标识，如 "session_1718553600000_a1b2c3"
  userId: string | null                // 预留多用户，当前为 null
  params: SyncSessionParams            // 扁平 key-value，不写死字段
  state: 'running' | 'paused' | 'completed' | 'error'
  startedAt: number                    // Unix 毫秒
  updatedAt: number                    // 最后状态变更时间
  progress?: {                         // 可选，暂停时有值
    totalRows: number
    durationMs: number
  }
}

interface SyncRecordsFile {
  version: 1
  lastUpdated: string                  // ISO 8601
  records: SyncRecord[]
}
```

**理由**：与 `sync.state.json` 互补——`sync.state.json` 存逐标的同步进度（用于增量断点续传），`sync.records.json` 存会话级元数据（用于匹配判断）。

### 决策 2：匹配逻辑（deepEqual + state 过滤）

**规则**：

```
当前表单值 → 与 records[i].params 做 deepEqual
  │
  ├─ 匹配 && records[i].state ∈ ['running', 'paused']
  │     → "▶️ 继续同步"
  │
  └─ 否则 → "▶️ 开始同步"
```

- `completed`、`error` 状态的记录不触发"继续同步"（同步已结束）
- 即使从未有过该条件的同步记录（records 中无匹配），也走"开始同步"

**deepEqual 语义**：对 `params` 的所有 key 做递归比较。数组（如 `intervals`）按内容相等判断（顺序敏感，因为当前单选场景 `['1h']` 不存在乱序问题，未来多选时可升级为 set-equal）。

**备选方案（放弃）**：调 `POST /sync/match` 后端接口比较。放弃原因：records 数据量极小（< 10 条），本地比较零网络开销、无延迟，对用户更流畅。

### 决策 3：Upsert 覆写策略（方案 B）

**规则**：当新同步的 `params` 与已有记录的 `params` deepEqual 时，更新该记录（新 id、新 startedAt、state 重置为 running）；否则追加新记录。

**实现**：`SyncRecordManager.upsert(params) → SyncRecord`
1. 遍历 `records`，对每条 `params` 做 deepEqual
2. 匹配 → 原地更新 `id`、`startedAt`、`state: 'running'`、`updatedAt`
3. 不匹配 → `push` 新记录
4. 调用 `save()` 写磁盘

**理由**：同类条件的新同步覆盖旧记录，符合用户意图——用户改了条件就是新意图，改回旧条件时可能还想继续（此时若有 paused 记录则匹配到，若无则说明已完成或未开始过）。不需要"同条件多历史"的复杂度。

### 决策 4：全局锁与记录的关系

```
acquireLock(params)  // 内存单例锁 → 保证并发安全
  │
  ├─ 成功 → records.upsert(params) → state='running' → 执行同步
  │           ├─ 完成 → records.update(state='completed')
  │           ├─ 暂停 → records.update(state='paused')
  │           └─ 异常 → records.update(state='error')
  │
  └─ 失败 → 409 Conflict（锁被 running 或 cleaningUp 状态占用）
```

`currentSession`（内存锁）与 `sync.records.json`（持久化记录）职责分离：
- 锁控制并发 → 不需要持久化
- 记录用于匹配 → 必须持久化

### 决策 5：`dataType` 字段处理

| 层 | 改动 |
|---|------|
| `SyncSessionParams` | 新增 `dataType?: string` |
| `RunSyncStreamRequest` | 新增 `dataType?: string` |
| 后端 `run-stream` 处理器 | 接收并传入 `params` |
| 前端表单 | 当前硬编码 `'kline'`，随 `runSyncStream` body 传递 |

**理由**：虽当前只有 `'kline'` 一种数据种类，但数据模型一次到位，后续扩展不改变匹配逻辑。前端 UI 保持单选 disabled，但数据流已支持。

### 决策 6：`userId` 预留字段

**选择**：`SyncRecord` 包含 `userId: string | null`，当前始终为 `null`。`SyncRecordManager` 不做任何用户隔离逻辑。

**理由**：数据结构先留口子，后续多用户改造时文件格式无需迁移，只需：
1. 从认证中间件提取 userId
2. 创建/查询 record 时传入 userId
3. `GET /sync/records` 返回时加 `?userId=` query 过滤

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| `sync.records.json` 与 `sync.state.json` 数据不一致（如 record 标记 paused 但 state 中已有更新进度） | 两者各有职责，不要求强一致性。record 是会话元数据，state 是逐标进度。暂停时两者同时保存；异常时可能只保存了一方，但不影响匹配逻辑——匹配只看 record 的 `state` 字段 |
| 两个浏览器标签页同时操作：标签 A 暂停、标签 B 改条件点"开始同步"覆盖了 record | 全局锁保证只有一个同步在跑。标签 B 的"开始同步"在 `acquireLock` 成功后会 upsert 新 record，覆盖标签 A 的 paused record——这是正确行为，因为新同步覆盖旧意图 |
| `SyncRecordManager` 文件写入失败（磁盘满、权限不足） | 文件写入失败时记录 error 日志，不阻断同步流程。records 文件丢失的后果仅为"继续同步"退化为"开始同步"，不丢数据 |
| `dataType` 新增字段后，旧 record（无 dataType）与新表单值（有 dataType）不匹配 | 正确行为——不匹配应显示"开始同步"。用户升级后的首次同步会创建含 dataType 的新 record |
| 同步异常时 record 状态未更新为 error | `run-stream` 的 catch 块已处理（当前 `currentSession.state = 'paused'`），本次加 record 更新。双重保障 |
