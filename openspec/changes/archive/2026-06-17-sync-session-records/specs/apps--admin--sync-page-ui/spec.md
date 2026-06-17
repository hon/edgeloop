# 同步操作面板 UI Delta Spec

> 基础 spec: `openspec/specs/apps--admin--sync-page-ui/spec.md`
> 此文件仅包含本次变更的增量内容。

## MODIFIED Requirements

### Requirement: 点击"开始同步"按钮触发同步

同步操作面板 SHALL 提供一个三态按钮，根据当前表单条件与同步会话记录的匹配结果动态显示文案：

- 当存在一条 `state` 为 `running` 或 `paused` 的会话记录，其 `params` 与当前表单值（数据源、同步模式、数据种类、时间周期）deepEqual 匹配时 → 显示"▶️ 继续同步"
- 当同步正在执行中时 → 显示"⏸️ 暂停同步"，禁用表单输入
- 否则 → 显示"▶️ 开始同步"

匹配 SHALL 在组件挂载时及任一表单条件（数据源、同步模式、数据种类、时间周期）变化时立即执行（前端本地匹配，无需网络请求）。

按钮点击后的同步流程与现有规范一致（调用 SSE 端点）。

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
