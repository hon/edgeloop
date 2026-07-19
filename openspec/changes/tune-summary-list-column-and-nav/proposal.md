## Why

上一个变更 `refactor-summary-list-to-grid-table` 将 `/summary` 列表改为 GridEngine TableView，列名为「RoundTrip symbol」、值为裸 `symbol`。用户要求：
1. 列名改为中文「标的」，值改为项目统一的「标的名 + 标的id」双行格式（对齐 `trading-journal/ledger` 页的 `target-asset` 列）。
2. 去掉侧边导航栏的「写总结」入口（保留列表页右上角 CTA 作为唯一起点）。

## What Changes

- `SummaryListPage`：列 `symbol`（title「RoundTrip symbol」）→ `标的`，复用 GridEngine 已注册的 `target-asset` 列类型（renderer 渲染 `name` 双行 + `symbol` 等宽小字），行数据补充 `name = rt.instrument_name`。
- `Sidebar`：删除「总结复盘」分组下的「写总结」子菜单项（path `/summary/create`）。

## Capabilities

### New Capabilities
- _(无)_

### Modified Capabilities
- `apps--crypto--web--summary-ui`：在「列表展示 RoundTrip symbol」Scenario 中补充展示格式约束（标的名 + 标的id，对齐 ledger 页标的列），不改变列存在性语义。

## Impact

- 代码：`src/apps/crypto/web/src/pages/summary/SummaryListPage.tsx`（列定义 + enrichedSummaries 加 name 字段）、`src/apps/crypto/web/src/components/Sidebar.tsx`（删导航项）。
- 依赖：复用 `target-asset` 列类型（ledger 页已注册，模块级单例，本页行数据含 `name`/`symbol` 语义完全匹配，安全复用，无 lesson-046 冲突）。
- Spec：小补充，无新建 requirement。
- 风险：低。纯展示 + 导航结构微调。
