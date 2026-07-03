## 1. TableView 列调整实现

- [x] 1.1 在 `useReactTable` 配置中启用 `enableColumnResizing: true` 和 `columnResizeMode: 'onChange'`
- [x] 1.2 在 `<th>` 中添加 resize handle（`<div>`），绑定 `onMouseDown={header.getResizeHandler()}` 和 `onTouchStart={header.getResizeHandler()}`
- [x] 1.3 为 resize handle 添加样式：`position: absolute; right: 0; top: 0; bottom: 0; width: 5px; cursor: col-resize`
- [x] 1.4 添加拖拽中视觉反馈：当 `header.column.getIsResizing()` 时 handle 变蓝色
- [x] 1.5 确保 `<th>` 有 `position: relative`（TanStack 需要）
- [x] 1.6 运行 grid-engine 测试套件，确认 87 passed
