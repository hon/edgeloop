## Context

总结模板编辑器（`src/apps/crypto/web/src/pages/summary/SummaryTemplateEditorPage.tsx`）是盘前检查模板编辑器（`PretradeTemplateCreatePage.tsx`）的孪生页，但实现时未对齐：

- **策略绑定缺失**：后端 `services/trading/server/summary.ts` 的 `createTemplate`/`updateTemplate` 已接受 `strategy_id`，`summary_templates` 表已有 `strategy_id VARCHAR(128)` 列。前端 `summary-api.ts` 的 `createTemplate` 类型也含 `strategy_id`。但 `SummaryTemplateEditorPage` 既没拉取策略列表、也没渲染下拉框、payload 更漏传 `strategy_id` → 用户无法绑定策略，且保存时即便 URL 带参也丢字段。
- **label/placeholder 范式分裂**：pretrade 用 `显式 label + placeholder 示例`；summary 把字段名塞进 placeholder（`placeholder="模板名称 *"`），无 `<label>`。
- **样式 token 与结构不复用**：pretrade 单文件 403 行、内联全部逻辑、`oklch(0.55_0.25_280)` 焦点色、lucide 图标；summary 用 `--brand` 变量、左右分栏（编辑+预览）、`getFieldEditor` 抽到 `fieldTypeRegistry`。两者视觉近似但代码无法共享。

当前 `fetchStrategies()` 定义在 `src/apps/crypto/web/src/pages/pretrade-check/pretrade-api.ts`，summary 若要复用需跨目录 `../pretrade-check/pretrade-api` import —— 违反模块内聚。

## Goals / Non-Goals

**Goals:**
- 总结模板编辑器支持**绑定交易策略**（下拉选择，可"不关联策略"），保存时正确携带 `strategy_id` 到后端。
- label/placeholder 范式与 pretrade 对齐：字段名走 `<label>`，placeholder 仅作示例提示。
- 视觉结构与样式 token 与 pretrade 编辑器对齐（统一的圆角/边框/焦点色 `oklch(0.55_0.25_280)`、一致的卡片与表单项间距），保留"实时预览"作为 summary 独有增强。
- 抽出共享的 `fetchStrategies`/`StrategyOption` 到 `src/apps/crypto/web/src/api/strategies.ts`，pretrade 与 summary 共用，消除跨目录 import。

**Non-Goals:**
- 不改后端（strategy_id 能力已就绪）。
- 不改 RoundTrip 结算、总结 CRUD、字段类型注册表等其它逻辑。
- 不引入新依赖。
- 不改动 pretrade 编辑器的既有行为，仅调整其 import 来源。

## Decisions

### D1：策略绑定的数据获取位置
抽 `fetchStrategies()` / `StrategyOption` 到新建 `src/apps/crypto/web/src/api/strategies.ts`（crypto/web 的共享 api 层，与现有 `scan.ts`/`pretrade-api.ts` 同级）。
- **Alternatives considered**：① summary 直接 `import { fetchStrategies } from '../pretrade-check/pretrade-api'` —— 跨目录耦合，坏味道，否决。② 在 `summary-api.ts` 复制一份 `fetchStrategies` —— DRY 违反，否决。③ 抽到 `shared/ui` —— 过度提升，该 api 仅 crypto/web 用，否决。
- **Rationale**：api 层是 crypto/web 内多页面共享的正确归属，pretrade 改为从该模块 re-export 或改引用，零行为变更。

### D2：策略下拉的 UI 形态
复用 pretrade 编辑器的"策略"下拉结构：`<label>策略</label>` + `<select>`（首项"不关联策略"=空值），样式 token 用 `oklch(0.55_0.25_280)` 与 pretrade 完全一致。
- **Rationale**：用户明确要求"和 pretrade 对齐"，逐元素同构最直观。

### D3：字段名 label 范式
每个输入项改为 `flex flex-col gap-1.5` 容器 + `<label className="text-sm font-medium text-[var(--foreground)]">字段名 *</label>` + `<input placeholder="示例提示">`。必填星标移到 label 内。
- **Rationale**：消除 placeholder 承载字段名的歧义，统一两页交互。

### D4：样式 token 统一
summary 编辑器弃用 `--brand` 焦点变量，改用 `oklch(0.55_0.25_280)`（焦点边框）+ `focus:shadow-[0_0_0_2px_oklch(0.55_0.25_280/0.3)]`（焦点光晕），与 pretrade 逐字符一致。圆角 `rounded-lg`、边框 `border-[var(--border)]`、卡片 `bg-[var(--surface)]` 沿用项目既有变量（两者本就一致），主要补齐焦点态差异。
- **Rationale**：用户指出"界面反应出来结构不一样"，焦点态是最直观的差异点，统一后两页视觉同源。
- **ponytail**：保留 summary 独有的"实时预览"右栏（这是合理的功能差异，非过度设计），不强删。

### D5：状态/逻辑结构（复用 vs 重写）
不强行把 summary 编辑器重构成 pretrade 的"分类/检查项"嵌套结构——两者数据模型本质不同（pretrade 是 `categories→items`，summary 是扁平 `fields`），强行同构会引入错误抽象。**仅对齐视觉外壳（label 范式、样式 token、卡片间距）与补齐策略绑定**，逻辑结构维持 summary 自身的 `fields` 模型 + `getFieldEditor` 分发。
- **Rationale**：用户说"结构非常像但代码结构不一样"——根因是视觉未对齐，而非数据模型需统一。YAGNI：不为对齐而引入共享基类/高阶组件，那会过度设计。

## Risks / Trade-offs

- **[Risk] 改 `pretrade-api.ts` 的 import 源导致 pretrade 测试/页面 broken** → Mitigation：pretrade-api.ts 保留 `fetchStrategies` 的 re-export（或仅改 PretradeTemplateCreatePage 的 import 路径），编译 + 跑两页测试确认。
- **[Risk] 策略列表为空时下拉仅有"不关联策略"** → Mitigation：`fetchStrategies().catch(() => [])` 已兜底；空列表下保存 `strategy_id: ''` → 后端存 NULL，符合预期。
- **[Risk] 旧模板（无 strategy_id）编辑时下拉回显** → Mitigation：`setStrategyId(t.strategy_id || '')`，空则默认"不关联策略"，与 pretrade 一致。

## Migration Plan

纯前端改动，无数据迁移、无后端变更。
1. 新增 `src/apps/crypto/web/src/api/strategies.ts`。
2. 改 `pretrade-api.ts`：移除 `fetchStrategies`/`StrategyOption` 定义，改为从新模块引用（re-export 保兼容）。
3. 改 `PretradeTemplateCreatePage.tsx` import 路径（如 re-export 则无需改）。
4. 改 `SummaryTemplateEditorPage.tsx`：加策略下拉 + label 范式 + 样式 token 对齐 + payload 携带 strategy_id。
5. 验证：`pnpm --filter @hon/edgeloop/crypto-ui test src/pages/summary src/pages/pretrade-check` 全过；Vite 热更新后在 5174 核对两页视觉一致。
- **Rollback**：git revert 单个文件即可，无外部副作用。

## Open Questions

<!-- 无待决项；策略绑定的后端能力已确认存在。 -->
