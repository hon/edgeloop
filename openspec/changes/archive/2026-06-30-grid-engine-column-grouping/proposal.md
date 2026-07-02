## Why

Grid Engine 目前各列平铺展示，无法表达"这些列属于同一个逻辑区块"的语义关系（如"开仓信息"包含 entry/entryDate/direction/leverage 列，"风控信息"包含 sl/tp/maxLoss 列）。在交易日志等高密度表格场景中，列分组能：

- 表头通过嵌套标题提高信息组织度，降低扫视成本
- 为其他视图（Board/Calendar）提供按组排列列的依据
- 为未来"显示/隐藏整组列"等交互打下基础

当前 TableView 只有单层表头，列之间没有逻辑归属关系。这是一项数据模型层的语义增强，而非视觉装饰。

## What Changes

- `ColumnSchema` 新增 `groupId?: string` 和 `groupTitle?: string` 可选字段
- `TanStackAdapter` 按 `groupId` 对列进行分组，生成 TanStack 嵌套 `ColumnDef[]` 结构
- `TableView` 零改动（TanStack 原生支持嵌套表头渲染）
- 所有现有 Schema 定义不受影响（`groupId` 可选，不设 = 原行为）

**不涉及破坏性变更。**

## Capabilities

### New Capabilities
- `shared--grid-engine--column-grouping`: 为 Grid Engine 的 ColumnSchema 增加列分组语义，使同一逻辑组的列能在表头渲染为嵌套标题，并为后续按组操作列（显示/隐藏整组）提供数据层支持。

### Modified Capabilities

无。

## Impact

| 范围 | 影响 |
|------|------|
| `src/shared/grid-engine/src/types.ts` | `ColumnSchema` 新增 `groupId` / `groupTitle` |
| `src/shared/grid-engine/src/adapter/TanStackAdapter.ts` | `createTanStackColumns` 改为分组生成嵌套 `ColumnDef[]` |
| `src/shared/grid-engine/src/views/TableView.tsx` | 无改动（TanStack 自动处理嵌套表头） |
| `src/shared/grid-engine/test/adapter/TanStackAdapter.test.ts` | 新增分组测试用例 |
