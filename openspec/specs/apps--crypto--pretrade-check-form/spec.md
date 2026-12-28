

## Purpose

盘前检查表的前端表单交互与检查记录 API 契约。

## Requirements

### Requirement: 创建检查表页面

系统 SHALL 提供 `/pretrade-check/checks/create` 路由，渲染盘前检查记录创建表单。

#### Scenario: 路由存在
- **WHEN** 用户导航到 `/pretrade-check/checks/create`
- **THEN** 系统 SHALL 渲染 `PretradeCheckFormPage` 组件，标题显示"新建检查表"

#### Scenario: 创建模式默认加载模版列表
- **WHEN** 页面加载（创建模式，无 `id` 参数）
- **THEN** 系统 SHALL 从 `GET /api/pretrade/templates` 加载模版列表供用户选择
- **AND** 如果加载失败，SHALL 显示错误提示和重试按钮

#### Scenario: 选择模版后加载检查项
- **WHEN** 用户从下拉列表中选择一个模版
- **THEN** 系统 SHALL 加载模版详情（`items`、`suggestions`）
- **AND** 渲染所有检查项供用户作答
- **AND** 顶部显示模版名称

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

### Requirement: 标的符号输入

系统 SHALL 提供标的符号（instrument_id）输入功能，支持最近使用记录。

#### Scenario: 输入标的符号
- **WHEN** 用户在输入框中输入符号并按回车或失焦
- **THEN** 系统 SHALL 将输入值转为大写并显示在输入框中
- **AND** 将符号存入 localStorage `pretrade-recent-symbols`（最多 8 个，去重、新值在前）

#### Scenario: 最近符号快速选择
- **WHEN** 页面加载且 localStorage 有最近符号记录
- **THEN** 系统 SHALL 在输入框下方显示"最近："标签和符号按钮列表
- **WHEN** 用户点击某个最近符号按钮
- **THEN** 系统 SHALL 将该符号设为当前值

### Requirement: 检查项作答

系统 SHALL 按分类（category）分组展示检查项，支持勾选和打分两种作答方式。

#### Scenario: 渲染勾选题
- **WHEN** 检查项 `type` 为 `check`
- **THEN** 系统 SHALL 渲染一个 checkbox 或 toggle，表示通过/未通过
- **AND** 显示检查项标题和描述
- **AND** 如果是 `required` 项，显示"必填"标记

#### Scenario: 渲染打分题
- **WHEN** 检查项 `type` 为 `score`
- **THEN** 系统 SHALL 渲染一组选项按钮（从 `options[]` 读取）
- **AND** 用户点击某个选项即选中其分值
- **AND** 显示当前选中值/最大值

#### Scenario: 分类展示
- **WHEN** 检查项有 `category` 字段
- **THEN** 系统 SHALL 按 `category` 分组展示
- **AND** 每个分类显示该类的小计分数和权重分

### Requirement: 实时评分计算

系统 SHALL 在用户作答时实时计算评分并显示。

#### Scenario: 实时计算总分
- **WHEN** 用户选择/切换任何检查项
- **THEN** 系统 SHALL 立即重新计算：
  - 各分类的小计分和权重分
  - 综合评分（0-100）
- **AND** 更新页面上的评分显示和进度条

#### Scenario: 评分计算规则
- **WHEN** 计算综合评分
- **THEN** 勾选题通过得该项满分（100/项数），未通过得 0
- **AND** 打分题直接取用户选择的 `value`
- **AND** 综合评分 = 所有项得分平均值，四舍五入取整

### Requirement: 建议卡片

系统 SHALL 基于综合评分显示对应的建议文案。

#### Scenario: 渲染建议
- **WHEN** 综合评分变化
- **THEN** 系统 SHALL 从当前模版的 `suggestions[]` 中找到匹配的建议（score 阈值）
- **AND** 以彩色卡片形式展示建议文案
- **AND** 建议卡片的颜色随建议类型变化（取 `type` 字段：error=红, warning=黄, info=蓝, success=绿）

### Requirement: 保存检查记录

系统 SHALL 支持创建和更新检查记录。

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
- **AND** `status` 通过 `computedStatus` 函数计算：所有勾选题通过则为 `'passed'`，否则 `'failed'`

### Requirement: API — 创建检查记录

后端 SHALL 提供 `POST /api/pretrade/checks` 接口创建检查记录。

#### Scenario: 成功创建
- **WHEN** 客户端 POST `/api/pretrade/checks` 携带合法请求体
- **THEN** 服务端 SHALL 返回 201 状态码和新创建的检查记录对象
- **AND** 返回的 `id` 字段不为空
- **AND** 返回的 `created_at` 和 `checked_at` 为当前时间戳

#### Scenario: 参数校验
- **WHEN** 请求体缺少 `template_id` 或 `answers`
- **THEN** 服务端 SHALL 返回 400 状态码

### Requirement: API — 更新检查记录

后端 SHALL 提供 `PUT /api/pretrade/checks/:id` 接口更新检查记录。

#### Scenario: 成功更新
- **WHEN** 客户端 PUT `/api/pretrade/checks/:id` 携带合法请求体
- **THEN** 服务端 SHALL 返回更新后的检查记录对象
- **AND** `checked_at` 更新为当前时间戳

#### Scenario: 记录不存在
- **WHEN** 指定的 `id` 不存在
- **THEN** 服务端 SHALL 返回 404 状态码
