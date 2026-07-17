## Context

上一轮归档的 `align-summary-template-editor` 已将**编辑器**页对齐盘前检查范式。本次补齐**列表**页：当前 `SummaryTemplateListPage.tsx` 用手写 `grid gap-3` 卡片 + `--brand` 蓝按钮，而 `PretradeTemplateListPage.tsx` 已用 `@hon/edgeloop/grid-engine` 的 `TableView` + 品牌紫 token + 副标题 + 空态引导按钮，二者不一致。

`TableView` 已在盘前检查列表页验证可用（列 schema、自定义列类型 `template-actions`、`registerColumnType`）。`SummaryTemplate` 接口仅有 `strategy_id`（无 `strategy_name`），但上一轮已沉淀共享 `api/strategies.ts` 的 `fetchStrategies()`，可在前端构建映射。

约束（来自 DESIGN.md D4 / 上轮 design）：品牌色 `oklch(0.55_0.25_280)` 仅用于 CTA/链接/焦点态；表格行高紧凑 36px（grid-engine 交易场景默认）。

## Goals / Non-Goals

**Goals:**
- 总结列表页改用 `TableView`，列对齐盘前检查（名称/策略/描述/字段数/操作）
- 视觉 token 统一为品牌紫 `oklch(0.55_0.25_280)` + 错误红 `oklch(0.55_0.23_25)`，移除 `--brand`
- header 副标题、空态引导按钮、加载/错误态页头包裹，与盘前检查列表逐项同构

**Non-Goals:**
- 不修改后端 `SummaryTemplate` 接口或 `fetchTemplates` 返回结构
- 不改动盘前检查列表页（它已是目标范式）
- 不引入新依赖（grid-engine / fetchStrategies 均已存在）

## Decisions

### D1. 复用 TableView 而非手写表格 div
**选择**：直接复用 `@hon/edgeloop/grid-engine` 的 `TableView` + `ColumnSchema`，照搬盘前检查列表的列定义模式。
**备选**：手写 `<table>` + Tailwind 类伪装成表格。
**理由**：与盘前检查列表页式同构是本次目标；复用既有组件保证行高、排序、空态交互一致性，且零新增代码风险。手写表格会重新发明已存在的表格样式，违反 DRY。

### D2. 操作列注册独立 `summary-actions` 类型
**选择**：在 summary 列表页内 `registerColumnType({ type: 'summary-actions', ... })`，渲染「编辑」`Link` + 「删除」`button`，样式同盘前 `template-actions`（紫编辑 / 红删除文字链接）。
**理由**：`registerColumnType` 是全局注册（grid-engine 单例），若 summary 也注册同名 `template-actions` 会与盘前检查列表冲突/覆盖。用独立名称 `summary-actions` 隔离，避免跨页副作用。注册前用 `isColumnTypeRegistered('summary-actions')` 守卫，与盘前检查列表同款防御。

### D3. 策略名前端 enriched（不碰后端）
**选择**：列表加载时 `Promise.all([fetchTemplates(), fetchStrategies()])`，用 strategies 构建 `Map<strategy_id, name>`；`useMemo` 将每行 enriched 为 `{ ...t, strategy_name: map.get(t.strategy_id) ?? '' }`。
**理由**：`SummaryTemplate` 仅含 `strategy_id`，后端未返回 `strategy_name`。前端 map 复用上一轮共享 `api/strategies.ts`，零后端改动、零接口契约变更。`fetchStrategies` 失败用 `.catch(() => [])` 兜底，列表照常渲染、策略列留空（spec 已规定此行为）。

### D4. token 与结构逐项对齐（来自 DESIGN.md D4）
- 新建按钮：`bg-[oklch(0.55_0.25_280)] text-white hover:bg-[oklch(0.40_0.20_280)]`
- 编辑链接：`text-[oklch(0.55_0.25_280)] hover:underline text-xs`
- 删除：`text-[oklch(0.55_0.23_25)] hover:underline text-xs bg-transparent border-0 cursor-pointer`
- header：`app-header` 含 `flex items-center justify-between`，左「模版列表」`h1` + `app-subtitle` 副标题，右新建按钮
- 空态：`rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center` + 「创建第一个模板」按钮
- 加载/错误态：`app-header` 包裹 + 加载「加载中...」/ 错误红字 + 重试按钮（`bg-[oklch(0.55_0.25_280)]`）

### D5. 删除确认带模板名
沿用盘前检查列表的 `window.confirm(\`确定删除模版「${name}」？\`)` 范式，summary 原 `confirm('确认删除该模板？')` 升级为带名确认，与盘前一致。

## Risks / Trade-offs

- **[Risk] enriched 后行对象含额外字段** → `TableView` 以 `ColumnSchema` 白名单取列，额外字段（strategy_name 已在 schema 内、map 无关）不影响渲染；`PretradeTemplate` 同理有 `[key:string]:unknown` 索引签名，grid-engine 兼容。
- **[Risk] 全局 `registerColumnType` 重复注册** → 用 `isColumnTypeRegistered` 守卫（盘前已验证此模式安全）。
- **[Risk] 策略名加载慢导致首屏策略列空白** → `Promise.all` 并行，模板列表不因策略接口慢而延迟（模板接口先 resolve 即渲染，map 为空时策略列暂空，属可接受降级）。

## Migration Plan

纯前端改动，无后端/数据迁移。部署即生效（Vite 构建后 5174 自动更新）。回滚：`git revert` 本次提交即可恢复卡片布局。

## Open Questions

（无——需求与范式均明确，盘前检查列表页为既定参考实现）
