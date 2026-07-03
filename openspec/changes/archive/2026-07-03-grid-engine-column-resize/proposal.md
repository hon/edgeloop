## Why

TableView 目前不支持列宽调整。交易记录页等列较多时，内容被截断或空间浪费，用户无法按需调整列宽以适配内容。列拖拽调整宽度是标准数据表格的基础交互能力，让用户能主动控制显示布局。

TanStack Table v8 已内置 `enableColumnResizing` + `getResizeHandler()`，启用成本极低。`ColumnSchema` 已预留 `minWidth` / `maxWidth` 字段，无需 API 变更即可完成。

## What Changes

- TableView 中启用 column resizing（`useReactTable` 增加 `enableColumnResizing: true`）
- 每个表头 `<th>` 渲染 resize handle（`<div>` 手柄），hover 显示 `col-resize` 光标
- 拖拽中 handle 高亮反馈（蓝色竖线）
- 列宽受 `ColumnSchema.minWidth` / `maxWidth` 约束

无 API 变更，无需修改消费方代码。

## Capabilities

### New Capabilities
- `column-resize`: Grid Engine 表格列宽拖拽调整能力

### Modified Capabilities

无。ColumnSchema 的 width/minWidth/maxWidth 字段已在 `shared--grid-engine--table-view` spec 中定义，本次仅实现新增交互行为，不改变已有契约。

## Impact

- **修改文件**: `src/shared/grid-engine/src/views/TableView.tsx`（~10 行新增）
- **无需修改**: TanStackAdapter、ColumnSchema 类型、消费方页面（TradingHistoryPage、TradingLedgerPage）
- **无新增依赖**
