## Why

Grid Engine Phase 1-3 已交付核心类型、Registry、Adapter、GridEngine 状态管理、TableView 渲染组件和 9 种内建列类型。当前 TableView 为只读模式——用户能看数据但不能修改。Phase 4 补齐 Cell 编辑能力，使 Grid Engine 从「只读展示」进化为「可读写交互」，覆盖 Cell 编辑、值校验和键盘可访问性。

## What Changes

- 替换 9 个 `noopEditor` 为真实 CellEditor（Input/DatePicker/Select/Checkbox/Rating/Tag/Link/Number/Price）
- 新增 CellEditorScheduler 组件：根据 ColumnTypeRegistry 查找 editor → 在 TableView Cell 中嵌入
- 编辑状态管理：指定哪个 Cell (rowIndex, columnId) 处于编辑模式，Enter 进入/Esc 退出
- 校验管道执行：顺序执行 `defaultValidators` + `ColumnSchema.validators`，产出 `ValidationResult`
- 键盘导航：箭头键移动焦点、Enter 编辑、Esc 取消、Tab 在可聚焦元素间移动
- ARIA 标注：`role="grid"`、`aria-readonly`、`aria-rowindex`、`aria-selected` 等

## Capabilities

### New Capabilities
- `grid-engine--edit-mode`: Cell 编辑模式、CellEditorScheduler 调度器、9 种内建 CellEditor、校验管道执行、键盘导航、ARIA 标注

### Modified Capabilities
- `grid-engine--table-view`: TableView 组件需扩展为支持 Cell 点击进入编辑、CellEditorScheduler 嵌入、键盘事件处理、ARIA 属性

## Impact

- `src/shared/grid-engine/src/views/TableView.tsx` — 扩展编辑支持（点击编辑、键盘事件、ARIA）
- `src/shared/grid-engine/src/registry/default-types.ts` — 替换 9 个 noopEditor 为真实编辑器
- `src/shared/grid-engine/src/views/CellEditorScheduler.tsx` — 新增编辑调度器
- `src/shared/grid-engine/src/views/edit-state.ts` — 新增编辑状态管理
- `src/shared/grid-engine/src/views/validators/` — 新增校验管道
- `src/shared/grid-engine/test/` — 新增编辑/校验/A11y 测试
