## MODIFIED Requirements

### Requirement: 历史总结查看 UI
系统 SHALL 提供历史总结列表与详情查看，详情 MUST 按写作时的模板快照展示（防漂移）。

#### Scenario: 查看历史列表
- **WHEN** 交易员访问历史总结列表
- **THEN** `GET /api/summary` 返回列表，显示模板名 + RoundTrip symbol + 提交时间

#### Scenario: 列表以 GridEngine TableView 渲染
- **WHEN** 交易员访问历史总结列表（`/summary`）
- **THEN** 系统以 GridEngine `TableView` 渲染表格，列为：RoundTrip symbol（text，sortable）、模板名（text，sortable）、提交时间（datetime，sortable）、操作（自定义 `summary-actions` 列类型）
- **AND** 每行操作的「查看」链接指向 `/summary/:id`，「编辑」链接指向 `/summary/:id/edit`

#### Scenario: 列表展示 RoundTrip symbol
- **WHEN** 列表渲染某行总结，且 `round_trip_id` 能关联到已结算 RoundTrip
- **THEN** symbol 列显示该 RoundTrip 的 `symbol`（关联 `GET /api/summary/round-trips` 映射）
- **AND** 若关联失败（如请求降级），symbol 列显示「—」，不影响其余列渲染

#### Scenario: 详情按快照展示
- **WHEN** 交易员打开某总结详情，且原模板已被修改
- **THEN** 详情使用 `template_snapshot.fields` 渲染字段与作答，不受当前模板定义影响
