# apps--crypto--strategy-management Specification

## Purpose

Crypto 应用中的策略管理 UI，包含策略列表、新增策略、编辑策略三个页面与侧边栏入口，提供策略的新建、查看、编辑与状态管理流程。

## Requirements

### Requirement: 侧边导航"策略管理"入口

应用侧边栏 SHALL 在"首页"和"扫描器"之间新增"策略管理"导航项，含可展开的子菜单。

#### Scenario: 导航渲染

- **WHEN** 应用启动
- **THEN** 侧边栏显示"策略管理"项，在"首页"之后、"扫描器"之前
- **THEN** "策略管理"展开后显示"添加策略"和"编辑策略"两个子菜单

#### Scenario: 子页面激活时父菜单高亮

- **WHEN** 用户导航到 `/strategies/create`
- **THEN** "策略管理"父菜单保持高亮/展开状态

### Requirement: 策略列表页（`/strategies`）

页面 SHALL 以表格形式展示所有策略，每行显示名称、描述、状态和操作按钮。

#### Scenario: 列表页正常渲染

- **WHEN** 访问 `/strategies`
- **THEN** 页面显示策略表格，包含列：名称、描述、状态、操作
- **THEN** 操作列包含"编辑"按钮

#### Scenario: 列表为空

- **WHEN** 没有策略数据
- **THEN** 显示空状态提示"暂无策略，点击添加第一个策略"，含跳转到新增页面的链接

### Requirement: 新增策略页（`/strategies/create`）

页面 SHALL 提供表单让用户输入策略名称、描述和选择状态。提交后跳回列表页。

#### Scenario: 成功创建策略

- **WHEN** 用户填写名称（必填）、描述（可选）、状态（下拉选择 `active/inactive/draft`）并点击提交
- **THEN** 调用 `POST /api/strategies`，成功后跳转到策略列表页

#### Scenario: 必填校验

- **WHEN** 用户未填写名称直接提交
- **THEN** 页面显示"策略名称不能为空"错误提示，不提交表单

#### Scenario: 取消创建

- **WHEN** 用户点击"取消"
- **THEN** 返回策略列表页

### Requirement: 编辑策略页（`/strategies/:id/edit`）

页面 SHALL 加载已有策略数据并允许编辑名称、描述和状态。

#### Scenario: 加载已有策略

- **WHEN** 访问 `/strategies/1/edit`
- **THEN** 页面调用 `GET /api/strategies/1` 加载数据，表单预填当前值

#### Scenario: 成功更新策略

- **WHEN** 用户修改名称或状态后提交
- **THEN** 调用 `PUT /api/strategies/:id`，成功后跳转到策略列表页

#### Scenario: 策略不存在

- **WHEN** 访问 `/strategies/99999/edit`
- **THEN** 显示"策略不存在"错误提示，含返回列表页的链接

### Requirement: 页面风格统一

SHALL 遵循 DESIGN.md 中的设计规范：
- 卡片（8px 圆角，16px padding）
- 表单元素（6px 圆角，focus 时品牌色 ring）
- 表格（36px 行高，数值列右对齐）
- 间距为 4 的倍数

#### Scenario: 表单样式

- **WHEN** 输入框获得焦点
- **THEN** 边框变为品牌色，带有 2px shadow ring
