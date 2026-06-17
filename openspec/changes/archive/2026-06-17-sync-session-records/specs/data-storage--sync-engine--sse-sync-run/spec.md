# SSE 流式同步运行 Delta Spec

> 基础 spec: `openspec/specs/data-storage--sync-engine--sse-sync-run/spec.md`
> 此文件仅包含本次变更的增量内容。

## ADDED Requirements

### Requirement: SSE 同步端点集成同步记录生命周期

`POST /api/v1/admin/sync/run-stream` 端点 SHALL 在同步生命周期各阶段自动更新 `sync.records.json`：

- 获取锁成功后 SHALL 通过 `SyncRecordManager.upsert()` 写入/更新记录，state 为 `running`
- 同步正常完成后 SHALL 更新记录 state 为 `completed`
- 暂停时（主动暂停或 Plan C linger 超时）SHALL 更新记录 state 为 `paused`，并写入进度信息
- 异常时 SHALL 更新记录 state 为 `error`

记录更新 SHALL 不阻断同步流程：写入失败时记录 error 日志但同步继续执行。

#### Scenario: 同步开始前写入 running 记录

- **WHEN** `acquireLock()` 返回 true
- **THEN** `SyncRecordManager.upsert(params)` 被调用，state 为 `running`

#### Scenario: 同步完成后更新为 completed

- **WHEN** 同步执行完成（SSE complete 事件 status: 'ok'）
- **THEN** 对应记录 state 更新为 `completed`

#### Scenario: 暂停时更新为 paused 并写进度

- **WHEN** 用户主动暂停同步（POST /sync/pause）
- **THEN** 对应记录 state 更新为 `paused`
- **THEN** `progress.totalRows` 和 `progress.durationMs` 被写入记录

## MODIFIED Requirements

### Requirement: SSE 流式同步端点

后端 SHALL 新增 `POST /api/v1/admin/sync/run-stream` SSE 端点。

该端点 SHALL 接受和现有 `/sync/run` 相同的请求体参数（`exchange`、`intervals`、`mode` 等），额外增加 `mode` 字段（`"full"` / `"incremental"`）和 `dataType` 字段（可选，如 `"kline"`）。

端点 SHALL 与 `POST /api/v1/admin/sync/run` 共享同步执行锁（`acquireLock`/`releaseLock`），保证同一时间只有一个同步在执行。

#### Scenario: 发起 SSE 同步请求含 dataType

- **WHEN** 客户端 POST 到 `/api/v1/admin/sync/run-stream`，请求体含 `dataType: 'kline'`
- **THEN** 后端将 `dataType` 纳入 `SyncSessionParams`，写入同步记录
- **THEN** 响应 Content-Type 为 `text/event-stream`

#### Scenario: 已有同步在执行时返回 409

- **WHEN** 已有同步在执行中，收到新的 `/sync/run-stream` 请求
- **THEN** 返回 409 Conflict，内容为 `{"code":"SYNC_RUNNING","message":"同步正在执行中，请稍后重试"}`
