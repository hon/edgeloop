## Why

`/summary/templates/create` 与 `/pretrade-check/templates/create` 是孪生页面（总结模板本就复用盘前检查模板范式），但二者在三个维度严重不一致，违背"孪生复用"的设计初衷：

1. **策略绑定缺失**：后端 `summary` 服务已支持 `strategy_id`（DDL、`createTemplate`/`updateTemplate` 均接受），但前端 `SummaryTemplateEditorPage` 既未渲染"策略"下拉框、提交 payload 也漏传 `strategy_id`。用户预期总结模板能像盘前检查模板一样绑定交易策略，当前做不到。
2. **label/placeholder 范式不统一**：pretrade 用显式 `<label>模版名称 *</label>` + `<input placeholder="输入模版名称">`（label 是字段名、placeholder 是示例提示）；summary 把字段名塞进 `placeholder="模板名称 *"`，无显式 label。两页视觉与交互不一致。
3. **代码结构与样式 token 不复用**：pretrade 用 `oklch(...)` 原色 token 与 lucide 图标 + 单文件内联所有逻辑；summary 用 `--brand` CSS 变量 + 左右分栏 + `getFieldEditor` 抽到 `fieldTypeRegistry`。界面"看起来像"但代码结构不同，无法共享，违反 DRY。

## What Changes

- 在 `SummaryTemplateEditorPage` 增加**策略绑定**下拉框（数据来自 `fetchStrategies()`），并在 create/update payload 中正确传递 `strategy_id`。
- 将字段名从 `placeholder` 提取为**显式 `<label>`**，统一到 pretrade 的 label + placeholder 范式。
- **重构 `SummaryTemplateEditorPage` 的视觉结构与样式 token**，对齐 pretrade 编辑器：改用 `oklch(...)` 焦点色标（与 pretrade 一致）、统一圆角/边框/间距类、保留"实时预览"但用一致的卡片与表单项样式。
- 把 `fetchStrategies` / `StrategyOption` 从 `pretrade-api.ts` **抽到共享模块 `src/apps/crypto/web/src/api/strategies.ts`**，pretrade 与 summary 均从此引用，消除跨目录 import（summary 原本需 `../pretrade-check/pretrade-api` 的坏味道）。

## Capabilities

### New Capabilities
- `apps--crypto--summary--template-editor`: 总结模板编辑器前端能力——策略绑定、label 范式、与盘前检查编辑器结构/样式对齐。

### Modified Capabilities
<!-- 无 spec 级行为变更；仅前端实现对齐。后端 summary 服务的 strategy_id 能力已存在（见 services--trading--summary-core），不在此重复定义。 -->

## Impact

- 修改文件：
  - `src/apps/crypto/web/src/pages/summary/SummaryTemplateEditorPage.tsx`（主改动：加策略绑定 + 重构结构/样式）
  - `src/apps/crypto/web/src/pages/summary/summary-api.ts`（payload 类型补 `strategy_id` 传递确认）
  - `src/apps/crypto/web/src/api/strategies.ts`（新增共享模块）
  - `src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts`（移除重复的 `fetchStrategies`/`StrategyOption`，改为 re-export 或改引用）
  - `src/apps/crypto/web/src/pages/pretrade-check/PretradeTemplateCreatePage.tsx`（import 路径改为共享模块）
- 依赖：`react-router-dom`、现有 `lucide-react`（已安装）。无新依赖。
- 后端：无变更（strategy_id 已支持）。
- 测试：`SummaryTemplateEditorPage.test.tsx` 需补"策略下拉渲染 + 提交携带 strategy_id"断言；`pretrade-api` 移出函数后相关测试 import 调整。
