# Admin 后台 — 同步暂停/续传能力

## 概述

定义同步暂停/续传的整体交互流程，涵盖前端状态恢复、断线自动保存和断点续传的生命周期管理。

## 需求

### Requirement: 前端状态恢复流程

当用户重新打开 Admin 页面时，前端 SHALL 自动检测是否有未完成的同步会话并恢复交互状态。

流程：
1. 进入同步页面 → 调 `GET /api/v1/admin/sync/session`
2. 如果有 paused session，参数自动回填到表单
3. 按钮显示"继续同步"
4. 用户点击"继续同步" → 触发断点续传

#### Scenario: 从暂停中恢复

- **WHEN** 后端有 paused 状态的 session（exchange=OKX, intervals=1h, mode=incremental）
- **AND** 用户打开同步页面
- **THEN** 前端调 session API 检测到 paused session
- **THEN** 数据源选中 OKX，周期选中 1h，模式选为增量
- **THEN** 按钮显示"继续同步"

#### Scenario: 无 session 时正常显示

- **WHEN** 后端无 session
- **AND** 用户打开同步页面
- **THEN** 表单保持默认空值
- **THEN** 按钮显示"开始同步"

### Requirement: 断点续传生命周期

后端 SHALL 保证每次同步的运行结果（checkpoint）持久化到 `sync.state.json`。

当用户发起新同步时（以"开始同步"或"继续同步"方式），SyncManager SHALL 自动跳过已完成的标的，从 `lastTs + 1` 继续拉取。

用户不会感知到"断点续传"的底层实现——按钮上只有"继续同步"的语义提示。

#### Scenario: 续传行为

- **WHEN** 用户点击"继续同步"
- **AND** SyncManager 读取到已有 checkpoint（某标的 lastTs=1718000000000）
- **THEN** 该标的从 1718000000001 开始拉取新数据
- **THEN** 已完成的标的不再重复处理

#### Scenario: checkpoint 丢失后降级为全量

- **WHEN** 调用 `resetSession()` 清除 checkpoint
- **AND** 用户点击"开始同步"
- **THEN** 所有标的从 0 开始拉取
- **THEN** 符合"开始新同步"的预期

### Requirement: 多标签页互斥

同一时间后端只允许一个同步 session 运行。第二个标签页尝试同步时 SHALL 收到 409 并提示用户。

#### Scenario: 第二标签页收到冲突

- **WHEN** 标签页 A 正在同步中
- **AND** 标签页 B 点击"开始同步"
- **THEN** 标签页 B 收到 409 响应
- **THEN** 标签页 B 显示"同步正在执行中，请稍后重试"
