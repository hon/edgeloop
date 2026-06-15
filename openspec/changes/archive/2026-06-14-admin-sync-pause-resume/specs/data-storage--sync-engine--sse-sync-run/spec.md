# SSE 流式同步运行 — Delta 变更

## ADDED Requirements

### Requirement: 同步锁支持 Session 标识

端点 SHALL 使用 `SyncSession` 对象替代原有的 `isRunning: boolean` 锁。

Session 包含：`id`、`params`（exchange/intervals/mode）、`state`（running/paused/completed）、`startedAt`、`abortController`。

#### Scenario: 第一次请求获取 session 锁

- **WHEN** 第一个客户端 POST 到 `/sync/run-stream`
- **THEN** 创建新的 SyncSession，state 为 running
- **THEN** 正常开始同步处理

#### Scenario: 第二个请求因 session 冲突返回 409

- **WHEN** session state 为 running，收到新的 `/sync/run-stream` 请求
- **THEN** 返回 409 Conflict

### Requirement: SSE 断线 linger 超时自动暂停

当客户端 SSE 连接断开时，端点 SHALL 启动 30 秒 linger 定时器。

如果 linger 超时前没有新的同步请求接入，SHALL：
1. 通过 AbortController 中止 SyncManager
2. 调用 `state.save()` 保存 checkpoint
3. 设置 session state 为 paused
4. 释放锁

#### Scenario: 客户端断开后 30 秒内未重连

- **WHEN** 客户端断开 SSE 连接
- **THEN** 后端启动 30 秒 linger 定时器
- **AND** 30 秒内无新请求接入
- **THEN** 后端中止 SyncManager，保存 checkpoint
- **THEN** session state 变为 paused

#### Scenario: 客户端断开后立即重连

- **WHEN** 客户端断开 SSE 连接，但立即（30 秒内）发起新的同步请求
- **THEN** 新请求会因 session 状态仍为 running 而收到 409
- **THEN** 前端通过 session API 判断后显示"后台同步进行中"（这种情况由前端处理，非 SSE 端点行为）

### Requirement: SyncManager 支持 AbortSignal 优雅停止

`SyncManager` 类 SHALL 支持可选的 `signal?: AbortSignal` 构造参数。

当 `signal.aborted` 变为 true 时，SyncManager SHALL：
- 在当前批次处理完成后中断循环
- 调用 `this.state.save()` 保存已完成的 checkpoint
- 不抛出异常，正常返回已处理的报告

#### Scenario: 调用 abort 后 SyncManager 安全停止

- **WHEN** 外部调用 `abortController.abort()`
- **AND** SyncManager 正在 `syncExchange` 中处理批次
- **THEN** 当前批次完成后检查 `signal.aborted` 为 true
- **THEN** 中断后续批次，保存 checkpoint
- **THEN** 返回已处理的同步报告

### Requirement: 新增 POST /api/v1/admin/sync/pause 端点

后端 SHALL 新增 `POST /api/v1/admin/sync/pause` 端点。

当收到 pause 请求时：
1. 检查当前 session 是否为 running 状态
2. 调用 `abortController.abort()` 通知 SyncManager 停止
3. 等待 SyncManager 安全停止后保存 checkpoint
4. 设置 session state 为 paused
5. 返回 200 `{"status":"paused","message":"同步已暂停"}`

#### Scenario: 正常暂停同步

- **WHEN** 当前 session 状态为 running
- **AND** 收到 POST `/api/v1/admin/sync/pause`
- **THEN** 后端中止同步并保存 checkpoint
- **THEN** 返回 200，body 包含 `status: "paused"`

#### Scenario: 无运行中的同步时暂停返回 400

- **WHEN** 当前 session 为 null 或 state 不为 running
- **AND** 收到 POST `/api/v1/admin/sync/pause`
- **THEN** 返回 400 `{"code":"NO_RUNNING_SYNC","message":"当前没有正在执行的同步"}`

### Requirement: 新增 GET /api/v1/admin/sync/session 端点

后端 SHALL 新增 `GET /api/v1/admin/sync/session` 端点。

返回当前同步会话信息：

```json
// 有 session 时
{ "hasSession": true, "id": "session_xxx", "state": "running"|"paused"|"completed", "params": { "exchange": "OKX", "intervals": ["1h"], "mode": "incremental" }, "startedAt": 1718000000000 }

// 无 session 时
{ "hasSession": false }
```

#### Scenario: 查询到暂停中的 session

- **WHEN** 调用 GET `/api/v1/admin/sync/session`
- **AND** 当前有 paused 状态的 session
- **THEN** 返回 `{ hasSession: true, state: "paused", params: {...}, ... }`

#### Scenario: 无 session 时

- **WHEN** 调用 GET `/api/v1/admin/sync/session`
- **AND** 当前没有 session
- **THEN** 返回 `{ hasSession: false }`
