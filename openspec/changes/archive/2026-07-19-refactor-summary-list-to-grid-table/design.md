## Context

`/summary` 列表页（`SummaryListPage.tsx`）当前以卡片 `grid` 展示总结，每张卡片含模板名 + 提交时间 + 查看/编辑链接。项目内其余列表页（`/summary/templates`、`/strategies`、`/pretrade-check/templates`、`/pretrade-check/checks`）统一采用 GridEngine `TableView` 表格范式，通过 `ColumnSchema[]` 声明列、自定义列类型（如 `summary-actions`）承载行内操作。

现状两处问题：
1. **视觉/交互割裂**：列表页风格与项目其他列表页不统一。
2. **Spec 偏离**：`apps--crypto--web--summary-ui` spec 的「历史总结查看 UI」要求列表显示「模板名 + RoundTrip symbol + 提交时间」，但当前卡片页与既有实现均未展示 symbol。

约束：
- 改动仅限前端展示层，不触及 `GET /api/summary` 等 API 契约。
- `SummaryRecord` 仅含 `round_trip_id`、`template_id`、`created_at` 等，无 symbol 字段，symbol 需经 `fetchRoundTrips()` 关联。

## Goals / Non-Goals

**Goals:**
- 用 GridEngine `TableView` 重写列表渲染，对齐 templates 列表页范式。
- 表格列：RoundTrip symbol / 模板名 / 提交时间 / 操作（查看+编辑）。
- 补全 symbol 列，满足现有 spec 契约。
- 保留写总结 CTA、空态引导、loading/error 态。
- 用测试钉死列与链接格式，防回退。

**Non-Goals:**
- 不改动写总结页（`RoundTripSummaryFormPage`）、详情页（`SummaryDetailPage`）。
- 不引入新依赖或新列类型（复用 `summary-actions`，已有注册路径）。
- 不做列表服务端分页/筛选后端改造（TableView 客户端排序/过滤即可）。

## Decisions

### D1. 复用 GridEngine `TableView` 而非自绘表格
**Why**：项目已标准化的列表渲染组件，自带排序、列宽、空态（`GridStatus.empty`）。自绘 `<table>` 会偏离规范、重复造轮子。
**Alternatives**：手写 `<table>` + Tailwind —— 否决，违反 AGENTS.md「统一 URL/组件范式」治理原则。

### D2. 独立列类型 `summary-list-actions`（不复用 templates 页的 `summary-actions`）
**Why**：templates 页已注册 `summary-actions`（渲染 编辑链接 + 删除按钮）。若本页复用同名类型并用 `isColumnTypeRegistered` 守卫跳过注册，则 renderer 取决于两页加载顺序——若 templates 页先加载，本页会误用「编辑+删除」renderer，多出删除按钮且缺查看链接，违背 spec。两种做法：
- (a) 新建独立类型 `summary-list-actions`（查看+编辑，无删除）；
- (b) 复用 `summary-actions`。
选 **(a)**：列类型注册表是模块级单例，同名类型跨页共享，复用会导致渲染语义冲突（ ponytail：最小意外原则 ）。`summary-list-actions` 语义精确对应「列表行操作」，与 templates 页的 `summary-actions`（含删除）互不干扰。本页用 `isColumnTypeRegistered('summary-list-actions')` 守卫避免自身重复注册抛错。

### D3. symbol 列通过 `fetchRoundTrips()` 关联映射
**Why**：spec 要求显示 RoundTrip symbol，而 `SummaryRecord` 无该字段。在 `useEffect` 中 `Promise.all([fetchSummaries(), fetchTemplates(), fetchRoundTrips().catch(()=>[])])` 三方并行拉取，构建 `Map<round_trip_id, {symbol, side, net_pnl}>` 供行数据富化（对齐 templates 页 `enrichedTemplates` 模式）。
**Alternatives**：后端在 `GET /api/summary` 返回中冗余 symbol —— 否决，属 API 契约变更，超出本次前端范畴。

### D4. 前端设计合规（DESIGN.md 基准）
- **配色**：CTA 按钮沿用 `--brand`（仅 CTA/链接/焦点态，覆盖率 <15%）；删除/错误态用 `--错误` 语义色；表头/正文用 `--foreground`/`--muted`。
- **间距**：遵循 4px 网格；表格单元格 padding 由 GridEngine 默认（与 templates 页一致），不手加 margin 类。
- **布局**：页头「交易总结」标题 + 右上角「写总结」CTA，结构与 templates 页「模版列表」页头同构。
- 不引入新视觉元素，完全对齐 templates 页观感。

## Risks / Trade-offs

- **[Risk]** `summary-actions` 列类型被两页注册，若注册顺序或守卫缺失会抛 "already registered"。
  → **Mitigation**：`isColumnTypeRegistered` 守卫包裹注册；renderer 容错处理缺字段。
- **[Risk]** `fetchRoundTrips()` 失败导致整页 error。
  → **Mitigation**：`.catch(() => [])` 降级为空映射，symbol 列显示「—」，不影响其余列。
- **[Risk]** 列表数据量大时客户端渲染性能。
  → **Trade-off**：当前总结量级小（个位数~数十），TableView 客户端排序足够；不在本次范围做虚拟滚动。

## Migration Plan

1. 改写 `SummaryListPage.tsx` 渲染层为 `TableView`。
2. 新增/扩展 `SummaryListPage.test.tsx` 表格断言。
3. 本地 `pnpm --filter @hon/edgeloop/crypto-ui dev` 验证列表渲染与链接。
4. 回归：跑 `crypto-ui` 全量测试。
5. 合并后无需后端重启（纯前端）；如需部署执行前端 build。

**Rollback**：单文件改动，git revert 即可回退到卡片渲染。

## Open Questions

- _(无，列设计与范式已锁定于 templates 页)_
