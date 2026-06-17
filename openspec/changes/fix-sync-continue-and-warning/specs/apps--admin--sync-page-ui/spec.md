# 同步操作面板 UI Delta Spec

> 基础 spec: `openspec/specs/apps--admin--sync-page-ui/spec.md`
> 此文件仅包含本次 Bug 修复的增量内容。

## MODIFIED Requirements

### Requirement: 点击"开始同步"按钮触发同步

同步操作面板 SHALL 提供一个三态按钮，根据当前表单条件与同步会话记录的匹配结果动态显示文案：

- 当存在一条 `state` 为 `running` 或 `paused` 的会话记录，其 `params` 与当前表单值 deepEqual 匹配时 → 显示"▶️ 继续同步"
- 当同步正在执行中时 → 显示"⏸️ 暂停同步"，禁用表单输入
- 否则 → 显示"▶️ 开始同步"

**点击"继续同步"时**，前端 SHALL 发送 `mode: 'incremental'` 到后端，无论表单中当前选中的同步模式是什么。后端使用 `sync.state.json` 中的 checkpoint 实现断点续传，跳过已完成的标的。

**SPA 内部导航保护**：当同步正在执行中（`syncState === 'syncing'`），用户点击侧边栏导航到其他页面时，系统 SHALL 弹出 `confirm()` 确认对话框，提示"同步任务正在进行中，离开后后台会自动暂停同步"。用户确认后才执行导航。

#### Scenario: 续传时发送增量模式

- **WHEN** 用户点击"继续同步"（`syncState === 'paused'`）
- **THEN** `runSyncStream` 请求体中的 `mode` 为 `'incremental'`

#### Scenario: SPA 导航时同步进行中弹窗确认

- **WHEN** 同步正在执行中（`syncState === 'syncing'`）
- **AND** 用户点击侧边栏菜单项导航到其他页面
- **THEN** 弹出 `confirm()` 对话框
- **THEN** 用户确认后执行导航
- **THEN** 用户取消后停留在当前页面

#### Scenario: 匹配到 paused 记录时显示"继续同步"

- **WHEN** 页面挂载后从 `GET /api/v1/admin/sync/records` 获取到 records
- **AND** 存在一条记录：`params = { exchange: 'OKX', mode: 'full', dataType: 'kline', intervals: ['1h'] }`，`state = 'paused'`
- **AND** 当前表单值与记录 params 完全一致
- **THEN** 按钮显示"▶️ 继续同步"

#### Scenario: 无匹配记录时显示"开始同步"

- **WHEN** 页面挂载完成
- **AND** 不存在与当前表单值 deepEqual 匹配的记录（或其 state 为 completed/error）
- **THEN** 按钮显示"▶️ 开始同步"

#### Scenario: 表单条件变化后按钮实时切换

- **WHEN** 当前按钮显示"继续同步"（匹配 paused 记录）
- **AND** 用户将数据源切换为其他数据源
- **THEN** 表单值与记录 params 不匹配 → 按钮立即变为"▶️ 开始同步"

#### Scenario: 同步执行中按钮变为"暂停同步"

- **WHEN** 用户点击"开始同步"或"继续同步"
- **THEN** 按钮变为"⏸️ 暂停同步"
- **THEN** 数据源、同步模式、数据种类、时间周期下拉菜单处于禁用状态
