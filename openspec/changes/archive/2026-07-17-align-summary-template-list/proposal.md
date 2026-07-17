## Why

上一轮已将总结模板**编辑器**页（`/summary/templates/create`）对齐到盘前检查编辑器范式（共享策略 API、label 范式、oklch token）。但总结模板**列表**页（`/summary/templates`）仍用手写卡片布局 + `--brand` 蓝色按钮，而盘前检查列表页（`/pretrade-check/templates`）已采用 `@hon/edgeloop/grid-engine` 的 `TableView` 表格 + `oklch(0.55_0.25_280)` 品牌紫 token + 副标题 + 空态引导按钮。两处列表页视觉与结构不一致，破坏同一产品内页式连贯性。

## What Changes

- 总结模板列表页从手写卡片列表改为复用 `TableView`（grid-engine），列对齐盘前检查列表：名称 / 策略 / 描述 / 字段数 / 操作。
- 新建按钮、编辑链接、删除链接的颜色 token 统一为 `oklch(0.55_0.25_280)`（品牌紫）与 `oklch(0.55_0.23_25)`（错误红），移除 `--brand` 蓝。
- header 增加 `app-subtitle` 副标题；加载态/错误态对齐盘前检查列表（含 header 包裹、重试按钮）。
- 空态从纯文字改为带"创建第一个模板"引导按钮的卡片。
- 策略列展示策略名：`SummaryTemplate` 仅有 `strategy_id`，前端加载时并行 `fetchStrategies()` 构建 `id → name` map 后 enriched（复用上一轮沉淀的共享 `api/strategies.ts`，不改动后端）。
- 操作列注册独立的 `summary-actions` 列类型（避免与盘前检查列表的 `template-actions` 同名冲突），渲染"编辑/删除"文字链接。

## Capabilities

### New Capabilities

（无新建能力）

### Modified Capabilities

- `apps--crypto--summary--template-editor`：扩展既有 requirement——总结模板列表页的呈现结构与视觉 token 须与盘前检查模板列表页（`@hon/edgeloop/grid-engine` 的 `TableView`）一致，含策略列、品牌紫 CTA token、副标题、空态引导按钮。

## Impact

- 代码：`src/apps/crypto/web/src/pages/summary/SummaryTemplateListPage.tsx`（主要改动）；`src/apps/crypto/web/src/api/strategies.ts`（已有的共享模块，列表页新增引用）。
- 依赖：`@hon/edgeloop/grid-engine`（TableView、registerColumnType、ColumnSchema）——盘前检查列表页已验证可用。
- 不改动后端、不改 `SummaryTemplate` 接口形态（策略名仅前端 enriched）。
- 不涉及跨层依赖、无鉴权变更、无新增外部输入。
