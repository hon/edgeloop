# apps--crypto--web--summary-ui Specification

## Purpose
TBD - created by archiving change dynamic-trade-summary-phase-b. Update Purpose after archive.
## Requirements
### Requirement: 总结模板管理 UI
系统 SHALL 提供 UI 让交易员创建、编辑、删除总结模板，每个模板由用户自由组合的字段构成（字段类型来自内置 7 种：text / number / select / score / tags / date / multi-select）。

#### Scenario: 创建含多种字段类型的模板
- **WHEN** 交易员在模板编辑器添加 text/number/select/score/tags/date/multi-select 各一个字段并保存
- **THEN** `POST /api/summary/templates` 被调用，返回 201，模板出现在模板列表

#### Scenario: 必填字段缺失时拦截提交
- **WHEN** 模板含 `required: true` 字段但该字段 label 为空
- **THEN** 前端禁用提交并显示提示，不发请求

#### Scenario: 实时预览
- **WHEN** 交易员在编辑器新增/修改一个字段
- **THEN** 右侧实时渲染该字段的编辑组件预览（与写总结页作答组件一致）

### Requirement: 写总结 UI
系统 SHALL 让交易员选定一笔已结算 RoundTrip 与某个模板，按模板字段作答并提交总结。

#### Scenario: 选择 RoundTrip 与模板并作答
- **WHEN** 交易员在写总结页选 RoundTrip + 选模板，按字段填写 answers 并提交
- **THEN** `POST /api/summary` 被调用，返回 201，同一 round_trip_id 再次提交走 upsert

#### Scenario: 真实数据来源
- **WHEN** 写总结页加载 RoundTrip 下拉
- **THEN** 数据来自 `GET /api/summary/round-trips`（真实 closed RoundTrip），非 mock

#### Scenario: 字段类型校验失败
- **WHEN** 前端提交非法 answers（如 text 传数字）
- **THEN** 后端返回 400，前端展示错误

### Requirement: 历史总结查看 UI
系统 SHALL 提供历史总结列表与详情查看，详情 MUST 按写作时的模板快照展示（防漂移）。

#### Scenario: 查看历史列表
- **WHEN** 交易员访问历史总结列表
- **THEN** `GET /api/summary` 返回列表，显示模板名 + RoundTrip symbol + 提交时间

#### Scenario: 列表以 GridEngine TableView 渲染
- **WHEN** 交易员访问历史总结列表（`/summary`）
- **THEN** 系统以 GridEngine `TableView` 渲染表格，列为：RoundTrip symbol（text，sortable）、模板名（text，sortable）、提交时间（datetime，sortable）、操作（自定义 `summary-list-actions` 列类型）
- **AND** 每行操作的「查看」链接指向 `/summary/:id`，「编辑」链接指向 `/summary/:id/edit`

#### Scenario: 列表展示 RoundTrip symbol
- **WHEN** 列表渲染某行总结，且 `round_trip_id` 能关联到已结算 RoundTrip
- **THEN** 该列标题为「标的」，单元格以双行展示：上行「标的名」（`instrument_name`）、下行等宽小字「标的id」（`symbol`，如 `VIRTUAL-USDT`），格式对齐 `trading-journal/ledger` 页的 `target-asset` 列
- **AND** 若关联失败（如请求降级），标的名与标的id均显示「—」，不影响其余列渲染

#### Scenario: 详情按快照展示
- **WHEN** 交易员打开某总结详情，且原模板已被修改
- **THEN** 详情使用 `template_snapshot.fields` 渲染字段与作答，不受当前模板定义影响

### Requirement: 前端字段类型注册表
前端 MUST 维护 `fieldTypeRegistry.ts`，7 种类型各绑定一个编辑组件与一个展示组件，与后端 `FieldTypeRegistry` 平行。

#### Scenario: 类型到组件映射
- **WHEN** 代码调用 `getFieldEditor('score')` / `getFieldViewer('tags')`
- **THEN** 分别返回分数编辑组件 / 标签展示组件

#### Scenario: 扩展第 8 种类型
- **WHEN** 新增类型只需在 registry 加一条映射
- **THEN** 主流程（编辑器/作答/详情）无需改动即支持新类型

