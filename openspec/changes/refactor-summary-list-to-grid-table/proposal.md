## Why

`/summary` 历史总结列表页当前用卡片式 `grid` 渲染（每张卡片显示模板名 + 提交时间），与项目内 `/summary/templates`、`/strategies`、`/pretrade-check/*` 等列表页采用的 **GridEngine `TableView` 表格范式**不一致，视觉与交互割裂。同时，当前卡片页**未显示 RoundTrip symbol**，偏离了 `apps--crypto--web--summary-ui` spec 中「历史总结查看 UI」要求的「显示模板名 + RoundTrip symbol + 提交时间」。

本次将列表页改造为 GridEngine `TableView` 渲染，对齐 templates 列表页范式，并补回 symbol 列以满足现有 spec 契约。

## What Changes

- 将 `SummaryListPage` 的卡片 `grid` 列表替换为 GridEngine `TableView` 表格渲染。
- 表格列设计（对齐 `/summary/templates` 列表页范式）：
  - `RoundTrip symbol`（text，sortable）— 从 `fetchRoundTrips()` 映射 `round_trip_id → symbol`，补全 spec 要求的 symbol 展示。
  - `模板名`（text，sortable）— 沿用现有 `templateName()` 映射。
  - `提交时间`（datetime，sortable）— `created_at` 格式化。
  - `操作`（自定义 `summary-actions` 列类型）— 含「查看」链接（`/summary/:id`）与「编辑」链接（`/summary/:id/edit`），对齐 templates 页的 actions 列实现。
- 保留：写总结入口（右上角 CTA）、空态引导、loading / error 态。
- 新增 `SummaryListPage.test.tsx` 中表格渲染断言（列标题、查看/编辑链接格式），钉死防止回退。
- 注册自定义列类型 `summary-actions`（与 templates 页已注册的同名类型复用，避免重复注册冲突——通过 `isColumnTypeRegistered` 守卫）。

## Capabilities

### New Capabilities
- _(无新 capability)_

### Modified Capabilities
- `apps--crypto--web--summary-ui`：在「历史总结查看 UI」requirement 下新增 Scenario，将列表渲染范式（GridEngine `TableView`，列为 symbol / 模板名 / 提交时间 / 操作）固化为受控契约，并明确列出须展示 RoundTrip symbol（修复现有实现偏离）。

## Impact

- **代码**：`src/apps/crypto/web/src/pages/summary/SummaryListPage.tsx`（重写渲染层，新增 `fetchRoundTrips` 调用与列定义）、`src/apps/crypto/web/src/pages/summary/test/SummaryListPage.test.tsx`（新增表格断言）。
- **依赖**：复用 `@hon/edgeloop/grid-engine` 的 `TableView`、`registerColumnType`、`isColumnTypeRegistered`、`ColumnSchema`、`CellRenderer`（templates 页已引入，无新依赖）。
- **Spec**：`apps--crypto--web--summary-ui` 增加 1 个 Scenario（列表表格渲染契约）。
- **风险**：低。纯前端展示层改造，不涉及 API 变更；列类型 `summary-actions` 已存在于 templates 页注册路径，需加 `isColumnTypeRegistered` 守卫避免重复注册抛错。
