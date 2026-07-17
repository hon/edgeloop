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

