## Context

TableView 当前使用 TanStack Table v8 渲染表格，列宽通过 `header.getSize()` 在 `<th>` 的 `style.width` 中设置。TanStack Table v8 内置了完整的 column resizing 机制：

- `enableColumnResizing` — 启用列调整（table 级别配置）
- `header.getResizeHandler()` — 返回 `onMouseDown` / `onTouchStart` 处理器
- `header.column.getIsResizing()` — 拖拽状态检测，用于视觉反馈
- `column.getCanResize()` — 当前列是否可调整大小

`ColumnSchema` 已定义 `width`（默认列宽）、`minWidth`（默认 50px）、`maxWidth`（默认 500px），`TanStackAdapter` 已映射为 TanStack 的 `size` / `minSize` / `maxSize`。

因此实现只需在 `TableView.tsx` 中启用该功能并渲染 resize handle，无需任何 API 变更。

## Goals / Non-Goals

**Goals:**
- 鼠标悬停在表头列分割线附近时，光标变为 `col-resize`
- 按住拖拽实时调整列宽，释放锁定
- 列宽受 `ColumnSchema.minWidth` / `maxWidth` 约束
- 拖拽中 resize handle 提供蓝色高亮视觉反馈

**Non-Goals:**
- 不支持通过拖拽隐藏列（隐藏列需通过 ViewSchema.hiddenColumns）
- 不支持列宽持久化（当前无服务端保存机制，后续可加）
- 不支持列宽重置到默认值（当前无此需求）

## Decisions

| 决策 | 选项 | 选择 | 理由 |
|------|------|------|------|
| resize mode | `onChange` / `onEnd` | `onChange` | 实时反馈，用户体验更佳。`onEnd` 仅在释放时一次性更新，视觉反馈差 |
| resize handle 宽度 | 3px / 5px / 8px | 5px | 足够 hover 命中又不过度遮挡 |
| 拖拽反馈 | 改变整列宽度 / handle 变色 | handle 变色 | 变色是 TanStack 推荐方式，性能开销最小。整列高亮需额外 CSS |
| 是否需要全局配置 | 是 / 否 | 否 | ColumnSchema 的 minWidth/maxWidth 已满足约束需求 |

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| TableView 行高变化时列宽跳动 | TanStack 的 `columnResizeMode: 'onChange'` 使用 `tableState.columnSizing` state，不影响行渲染，不导致跳动 |
| 消费方未设置 minWidth 时列宽可能缩太小 | 默认 minSize: 50px，已在 TanStackAdapter 中设置 `col.minWidth ?? 50` |
| resize handle 与已有的表头点击（排序）冲突 | handle 仅 5px 宽且 `position: absolute; right: 0`，位于列标题右侧边缘，与标题点击区域不重叠 |
