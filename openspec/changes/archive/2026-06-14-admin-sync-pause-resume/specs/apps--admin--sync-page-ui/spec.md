# 同步操作面板 UI — Delta 变更

## ADDED Requirements

### Requirement: 同步按钮支持三态状态机

同步操作面板的"开始同步"按钮 SHALL 支持三态状态机：**idle → syncing → paused → syncing → ...**

各状态下的按钮表现：

| 当前状态 | 按钮文字 | 是否可点击 | 点击触发 |
|---------|---------|-----------|---------|
| idle | "开始同步" | 是（表单必须已填写） | 调用 runSyncStream 发起同步 |
| syncing | "暂停同步" | 是 | 调用 pause API + abort SSE 连接 |
| paused | "继续同步" | 是 | 调用 runSyncStream 发起续传 |
| completed | "开始同步" | 是 | 调用 runSyncStream 发起新同步 |
| error | "开始同步" | 是 | 调用 runSyncStream 发起新同步 |

#### Scenario: 开始同步 → 按钮变为暂停

- **WHEN** 用户选择数据源和周期后点击"开始同步"
- **THEN** 调用 `runSyncStream` 发起 SSE 请求
- **THEN** 按钮文字变为"暂停同步"，且维持可点击状态
- **THEN** 下方日志区块出现并开始接收实时日志

#### Scenario: 暂停同步 → 保存 checkpoint → 显示继续

- **WHEN** 同步进行中，用户点击"暂停同步"
- **THEN** 前端 abort 当前 SSE 连接
- **THEN** 前端调用 `POST /api/v1/admin/sync/pause`
- **THEN** 按钮文字变为"继续同步"
- **THEN** 日志区域显示"同步已暂停，可点击'继续同步'续传"

#### Scenario: 继续同步 → 从断点续传

- **WHEN** 同步处于暂停状态，用户点击"继续同步"
- **THEN** 调用 `runSyncStream` 发起新的 SSE 请求
- **THEN** 后端从前一个 checkpoint 继续同步
- **THEN** 按钮文字变为"暂停同步"

#### Scenario: 同步自然完成 → 按钮回到开始

- **WHEN** SSE 推送 `complete` 事件（status=ok）
- **THEN** 按钮文字变为"开始同步"
- **THEN** 日志区域显示同步完成结果（行数、耗时）

#### Scenario: 表单未填写时按钮禁用

- **WHEN** 数据源或时间周期未选择
- **THEN** "开始同步"/"继续同步"按钮处于禁用状态

### Requirement: beforeunload 保护

同步进行中时，SHALL 注册 `beforeunload` 事件，在用户刷新或关闭页面时弹出确认弹窗。

同步暂停/完成/错误状态 SHALL 注销 `beforeunload` 事件。

#### Scenario: 同步进行中刷新页面

- **WHEN** 同步状态为 `syncing`
- **THEN** 浏览器注册 `beforeunload` 监听
- **WHEN** 用户刷新或关闭页面
- **THEN** 浏览器弹出"确认离开"弹窗

#### Scenario: 同步暂停后刷新页面不弹窗

- **WHEN** 同步状态变为 `paused`
- **THEN** `beforeunload` 监听被移除
- **WHEN** 用户刷新页面
- **THEN** 浏览器不弹出确认弹窗

### Requirement: 挂载时检测未完成 session

同步操作面板挂载时，SHALL 调用 `GET /api/v1/admin/sync/session` 检测是否有暂停中的同步会话。

如有暂停中的会话且参数与当前选择匹配，SHALL 自动填充对应参数并将按钮设为"继续同步"状态。

#### Scenario: 页面加载后检测到暂停的 session

- **WHEN** 同步操作面板挂载
- **THEN** 调用 `GET /api/v1/admin/sync/session`
- **WHEN** 返回 `{ hasSession: true, state: 'paused', params: { exchange: 'OKX', intervals: ['1h'], mode: 'incremental' } }`
- **THEN** 数据源自动选中 "OKX"，周期自动选中 "1h"，模式自动选中 "增量同步"
- **THEN** 按钮显示"继续同步"
- **THEN** 日志区域显示"有已暂停的同步会话"

## MODIFIED Requirements

### Requirement: 点击"开始同步"按钮触发同步

**原描述位置:** `apps--admin--sync-page-ui/spec.md` → `Requirement: 点击"开始同步"按钮触发同步`

更新为：

同步操作面板 SHALL 提供一个"开始同步"/"暂停同步"/"继续同步"按钮，按钮文字和功能随 syncState 变化。

用户点击后，SHALL 调用 SSE 端点发起同步请求（参考 `data-storage--sync-engine--sse-sync-run` 规范）。

**按钮在同步期间 SHALL 非禁用**（允许用户随时暂停）。

按钮在表单未填写或 session 无效时 SHALL 禁用。

#### 更新场景: 开始同步按钮状态

- **WHEN** 用户已选择数据源，syncState 为 idle/ completed/ error
- **AND** 用户点击按钮
- **THEN** syncState 变为 syncing，按钮文字变为"暂停同步"
- **THEN** 下方日志区块出现并开始接收实时日志

#### 更新场景: 未选择数据源时按钮禁用

- **WHEN** 数据源下拉为空 或 syncState 为 paused 且 session 不匹配
- **THEN** 按钮处于禁用状态
