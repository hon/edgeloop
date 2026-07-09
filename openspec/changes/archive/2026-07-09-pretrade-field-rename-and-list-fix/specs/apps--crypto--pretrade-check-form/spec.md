## MODIFIED Requirements

### Requirement: 编辑检查表页面

系统 SHALL 提供 `/pretrade-check/checks/:id/edit` 路由，渲染盘前检查记录编辑表单。

#### Scenario: 路由存在
- **WHEN** 用户点击检查列表中的"编辑"链接
- **THEN** 系统 SHALL 导航到 `/pretrade-check/checks/:id/edit`
- **AND** 渲染 `PretradeCheckFormPage` 组件，标题显示"编辑检查表"

#### Scenario: 编辑模式加载已有记录
- **WHEN** 页面加载（编辑模式，有 `id` 参数）
- **THEN** 系统 SHALL 从 `GET /api/pretrade/checks/:id` 加载检查记录
- **AND** 预填充所有表单字段（template、instrument_id、answers）
- **AND** 如果记录不存在，SHALL 显示"检查记录不存在"和返回链接

#### Scenario: 编辑模式标的预填
- **WHEN** 编辑模式加载完成且记录有 instrument_id
- **THEN** 系统 SHALL 将 instrument_id 转为大写设为 `searchQuery`
- **AND** 调用 `handleSelectInstrument` 填充 `selectedInstrument`
- **AND** 如果 instrument_id 为空，不自动填充标的

### Requirement: 保存检查记录

系统 SHALL 支持创建和更新检查记录，所有请求携带前端计算的 `status`。

#### Scenario: 创建检查记录
- **WHEN** 用户点击"保存"按钮（创建模式）
- **THEN** 系统 SHALL 验证必填项已填写
- **AND** 发送 `POST /api/pretrade/checks` 请求，包含 `computedStatus`
- **AND** 成功后跳转到 `/pretrade-check/checks` 列表页
- **AND** 失败时显示错误消息

#### Scenario: 更新检查记录
- **WHEN** 用户点击"保存"按钮（编辑模式）
- **THEN** 系统 SHALL 发送 `PUT /api/pretrade/checks/:id` 请求，包含 `computedStatus`
- **AND** 成功后跳转到 `/pretrade-check/checks` 列表页

#### Scenario: 必填验证
- **WHEN** 用户点击保存但有必填的勾选题未作答
- **THEN** 系统 SHALL 阻止提交并提示"请完成所有必填项"
- **AND** 高亮未完成的必填项

#### Scenario: 保存时的评分与状态计算
- **WHEN** 用户保存检查记录
- **THEN** 系统 SHALL 将当前前端计算的最新评分和状态一同发送到后端
- **AND** 请求体包含 `template_id`、`instrument_id`、`answers`、`score`、`status`、`note`
- **AND** `status` 通过 `computedStatus` 函数计算：全通过则为 `'passed'`，否则 `'failed'`
