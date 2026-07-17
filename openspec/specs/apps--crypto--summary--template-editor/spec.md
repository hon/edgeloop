# apps--crypto--summary--template-editor Specification

## Purpose
TBD - created by archiving change align-summary-template-editor. Update Purpose after archive.
## Requirements
### Requirement: 策略绑定下拉
系统 SHALL 在总结模板编辑器中提供"策略"下拉框，列出当前平台所有交易策略（来自 `GET /api/strategies`），首项为"不关联策略"（空值）。新建/编辑模板时选中的策略随表单提交。

#### Scenario: 渲染策略下拉
- **WHEN** 用户打开 `/summary/templates/create` 或 `/summary/templates/:id/edit`
- **THEN** 页面渲染一个"策略"下拉框，首项为"不关联策略"，其下罗列各策略名称

#### Scenario: 提交携带 strategy_id
- **WHEN** 用户选择某策略并保存模板
- **THEN** 请求 `POST /api/summary/templates` 或 `PUT /api/summary/templates/:id` 的 body 包含 `strategy_id` 字段且等于所选策略 ID

#### Scenario: 不关联策略提交空值
- **WHEN** 用户保持"不关联策略"并保存
- **THEN** 提交 `strategy_id` 为空字符串或省略，后端将该模板存为不绑定策略

#### Scenario: 编辑既有模板回显
- **WHEN** 打开一个已绑定策略的模板编辑页
- **THEN** 策略下拉框默认选中该模板已绑定的策略

### Requirement: label 与 placeholder 范式对齐
系统 SHALL 使总结模板编辑器的所有输入项采用与盘前检查模板编辑器一致的"显式 label + 示例 placeholder"范式：字段名置于 `<label>` 中（必填项在 label 内标注 `*`），`placeholder` 仅承载示例提示文本，不得把字段名塞进 placeholder。

#### Scenario: 模板名称与字段名使用显式 label
- **WHEN** 渲染模板名称输入框或任一字段名输入框
- **THEN** 其上方/同行存在 `<label>` 显示字段名，输入框 `placeholder` 为示例性提示（如"输入模板名称"），而非字段名本身

### Requirement: 视觉结构与样式 token 对齐
系统 SHALL 使总结模板编辑器的视觉外壳（卡片圆角、边框、表单项间距、输入焦点态）与盘前检查模板编辑器一致：焦点边框与光晕使用 `oklch(0.55_0.25_280)` 系 token（与 pretrade 逐字符一致），不得混用 `--brand` 焦点变量。

#### Scenario: 输入焦点态颜色一致
- **WHEN** 聚焦总结编辑器任意文本输入
- **THEN** 边框变为 `oklch(0.55_0.25_280)` 且带 `oklch(0.55_0.25_280/0.3)` 光晕，与盘前检查编辑器焦点态视觉相同

### Requirement: 共享策略 API 模块
系统 SHALL 使 `fetchStrategies()` 与 `StrategyOption` 类型从 `src/apps/crypto/web/src/api/strategies.ts` 共享模块导出，盘前检查与总结两个编辑器均从此引用，禁止跨目录 `../pretrade-check/pretrade-api` 式 import。

#### Scenario: 共享模块存在且被两页面引用
- **WHEN** 检查 `src/apps/crypto/web/src/api/strategies.ts`
- **THEN** 该文件导出 `fetchStrategies` 与 `StrategyOption`，且 `PretradeTemplateCreatePage` 与 `SummaryTemplateEditorPage` 均从 `@hon/edgeloop/crypto-ui` 的 api 路径或相对 `../api/strategies` 引用，无 `../pretrade-check/pretrade-api` 依赖

### Requirement: 列表页结构与 TableView 对齐
系统 SHALL 使总结模板列表页（`/summary/templates`）采用与盘前检查模板列表页一致的 `TableView`（来自 `@hon/edgeloop/grid-engine`）表格呈现，而非手写卡片列表。列须包含：名称、策略、描述、字段数、操作。

#### Scenario: 渲染表格而非卡片
- **WHEN** 用户打开 `/summary/templates` 且至少存在一个模板
- **THEN** 页面以 `TableView` 渲染表格，列依次为「名称 / 策略 / 描述 / 字段数 / 操作」，而非 `grid gap-3` 卡片列表

#### Scenario: 列内容正确
- **WHEN** 表格渲染某一行
- **THEN** 「名称」显示 `name`，「策略」显示由 `strategy_id` 经 `fetchStrategies()` map 得到的策略名（无绑定则空），「描述」显示 `description`，「字段数」显示 `fields.length` 个字段

#### Scenario: 操作列渲染编辑与删除
- **WHEN** 表格渲染「操作」列
- **THEN** 渲染「编辑」链接（跳转 `/summary/templates/:id/edit`）与「删除」按钮（带确认、按 id 调用 `deleteTemplate`），样式为紫编辑 / 红删除文字链接，与盘前检查列表的 `template-actions` 同构

### Requirement: 列表页视觉 token 与页头对齐
系统 SHALL 使总结模板列表页的 CTA、链接、删除等视觉 token 与盘前检查列表页一致：新建按钮与编辑链接使用品牌紫 `oklch(0.55_0.25_280)`（hover `oklch(0.40_0.20_280)`），删除使用错误红 `oklch(0.55_0.23_25)`；header 含 `app-subtitle` 副标题；空态为带「创建第一个模板」按钮的卡片；加载态/错误态含 `app-header` 包裹与重试按钮。

#### Scenario: 新建按钮使用品牌紫
- **WHEN** 渲染列表页 header 右侧「新建模板」按钮
- **THEN** 其背景为 `oklch(0.55_0.25_280)`、hover 为 `oklch(0.40_0.20_280)`，不使用 `--brand` 蓝

#### Scenario: 空态带引导按钮
- **WHEN** 模板列表为空
- **THEN** 页面渲染居中卡片，含「暂无模板」文案与「创建第一个模板」按钮（跳转 `/summary/templates/create`），而非纯文字提示

#### Scenario: 加载与错误态含页头
- **WHEN** 页面处于加载中或加载失败
- **THEN** 仍渲染 `app-header`（含「模版列表」标题），加载显「加载中...」、错误显红色提示并提供重试按钮

### Requirement: 列表页策略列数据来源（前端 enriched）
系统 SHALL 在总结模板列表页加载时并行调用 `fetchStrategies()`（来自共享 `api/strategies.ts`），构建 `strategy_id → strategy_name` 映射，将每行 `strategy_id` 转换为展示用的 `strategy_name` 字段。禁止为获取策略名而修改后端 `SummaryTemplate` 接口或 `fetchTemplates` 返回结构。

#### Scenario: 策略名正确映射
- **WHEN** 某模板 `strategy_id` 等于某策略的 `strategy_id`
- **THEN** 表格「策略」列显示该策略的 `name`；若 `strategy_id` 为空或不在策略列表中，显示空字符串

#### Scenario: 策略加载失败不阻断列表
- **WHEN** `fetchStrategies()` 失败
- **THEN** 列表仍正常渲染，「策略」列留空，不抛出未捕获错误

