# 同步会话记录持久化与智能匹配

## 概述

将同步会话元数据持久化到 `sync.records.json` 文件，前端根据用户当前选择的条件（数据源、同步模式、数据种类、时间周期）与记录进行 deepEqual 匹配，动态判定按钮应为"继续同步"还是"开始同步"。

## ADDED Requirements

### Requirement: 同步记录持久化文件

系统 SHALL 在 `data/market-data-sync/sync.records.json` 中持久化同步会话记录。

文件格式 SHALL 为 JSON，包含 `version`（固定为 `1`）、`lastUpdated`（ISO 8601 时间戳）和 `records`（会话记录数组）。

每条记录 SHALL 包含以下字段：
- `id`: 唯一标识（格式 `session_{timestamp}_{random}`）
- `userId`: 预留多用户字段，当前为 `null`
- `params`: 扁平 key-value 对象，包含同步的所有条件参数（`exchange`、`mode`、`dataType`、`intervals` 等），不写死字段名
- `state`: 会话状态（`running` | `paused` | `completed` | `error`）
- `startedAt`: 会话开始时间戳（Unix 毫秒）
- `updatedAt`: 最后状态变更时间戳（Unix 毫秒）
- `progress`: 可选，暂停时有值的进度信息（`totalRows`、`durationMs`）

#### Scenario: 创建同步时自动写入记录

- **WHEN** `acquireLock()` 成功获取同步锁
- **THEN** 系统调用 `SyncRecordManager.upsert(params)` 写入/更新记录，状态设为 `running`
- **THEN** 记录写入 `sync.records.json` 并持久化到磁盘

#### Scenario: 暂停同步时更新记录状态

- **WHEN** 用户主动暂停同步（`POST /sync/pause`）或 Plan C linger 超时自动暂停
- **THEN** 系统更新对应记录 `state` 为 `paused`、`updatedAt` 为当前时间
- **THEN** 若有进度信息（`totalRows`、`durationMs`），写入 `progress` 字段

#### Scenario: 同步完成时更新记录状态

- **WHEN** 同步自然完成（SSE `complete` 事件 `status: 'ok'`）
- **THEN** 系统更新对应记录 `state` 为 `completed`、`updatedAt` 为当前时间

#### Scenario: 同步异常时更新记录状态

- **WHEN** 同步执行中发生异常（SSE `complete` 事件 `status: 'error'` 或 `catch` 块捕获）
- **THEN** 系统更新对应记录 `state` 为 `error`、`updatedAt` 为当前时间

#### Scenario: 文件不存在时自动创建

- **WHEN** `SyncRecordManager` 初始化时 `sync.records.json` 不存在
- **THEN** 系统创建包含 `{ version: 1, lastUpdated: "<当前时间>", records: [] }` 的新文件

### Requirement: Upsert 覆写策略

系统 SHALL 采用 Upsert 策略管理记录：当新同步的 `params` 与已有记录 `params` 做 deepEqual 匹配时，更新该记录；否则追加新记录。

deepEqual SHALL 对 `params` 的所有 key 做递归值比较。数组（如 `intervals`）按顺序内容相等判断。

#### Scenario: 相同 params 的新同步覆盖旧记录

- **WHEN** 用户以 OKX-full-kline-1h 条件发起同步
- **AND** 已存在一条 params 完全相同的记录（无论其 state 为何）
- **THEN** 该系统 SHALL 更新该记录（新 id、startedAt 重置、state 为 running）
- **THEN** 不追加新记录

#### Scenario: 不同 params 的新同步追加新记录

- **WHEN** 用户以 TICKFLOW-incremental-1D 条件发起同步
- **AND** 不存在 params 匹配的记录
- **THEN** 系统追加一条新记录，state 为 running

#### Scenario: dataType 不匹配时视为不同步任务

- **WHEN** 旧记录 params 不含 `dataType` 字段
- **AND** 新同步 params 含 `dataType: 'kline'`
- **THEN** deepEqual 判定不匹配（key 集合不同）

### Requirement: 前端实时匹配判定

前端 ExchangeDetail 组件 SHALL 在挂载时通过 `GET /api/v1/admin/sync/records` 获取所有同步记录。

当四个条件（数据源、同步模式、数据种类、时间周期）中任一项变化时，SHALL 执行本地 deepEqual 匹配，动态判定按钮文案。

匹配规则 SHALL 为：
- 如果存在记录，其 `params` 与当前表单值 deepEqual 匹配，且 `state` 为 `running` 或 `paused` → 按钮显示"继续同步"
- 否则 → 按钮显示"开始同步"

#### Scenario: 挂载时检测到匹配的 paused 记录

- **WHEN** 页面挂载完成并拉取到 records
- **AND** 存在一条记录：`params = { exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] }`，`state = 'paused'`
- **AND** 当前表单值为 `{ exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] }`
- **THEN** 按钮显示"▶️ 继续同步"

#### Scenario: 切换数据源后按钮变回"开始同步"

- **WHEN** 当前按钮显示"继续同步"（匹配 paused 记录）
- **AND** 用户将数据源从 "OKX" 切换为 "TICKFLOW"
- **THEN** params 不匹配 → 按钮变为"▶️ 开始同步"

#### Scenario: 改回原条件后按钮恢复"继续同步"

- **WHEN** 用户将数据源从 "TICKFLOW" 切回 "OKX"
- **AND** 其他条件（mode、dataType、intervals）也恢复
- **AND** 仍存在一条 state 为 paused 的匹配记录
- **THEN** 按钮恢复"▶️ 继续同步"

#### Scenario: 匹配的记录 state 为 completed，不显示继续同步

- **WHEN** 存在一条 params 匹配的记录，但 `state = 'completed'`
- **THEN** 按钮显示"▶️ 开始同步"

#### Scenario: 从未有过该条件的同步记录

- **WHEN** 用户选择的条件在 records 中无任何匹配
- **THEN** 按钮显示"▶️ 开始同步"

### Requirement: GET /api/v1/admin/sync/records 端点

系统 SHALL 提供 `GET /api/v1/admin/sync/records` 端点，返回所有同步会话记录。

端点 SHALL 通过 `requireAuth` 中间件进行 API Key 认证。

#### Scenario: 查询所有记录

- **WHEN** 客户端 GET `/api/v1/admin/sync/records`
- **THEN** 返回 `{ records: [...], lastUpdated: "..." }`，其中 `records` 为所有会话记录数组

#### Scenario: 无记录时返回空数组

- **WHEN** `sync.records.json` 不存在或 records 为空
- **THEN** 返回 `{ records: [], lastUpdated: "..." }`
