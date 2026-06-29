## Context

Grid Engine Phase 1-3 交付了核心类型、ColumnType Registry、TanStack Adapter、GridEngine 状态管理、`useGridEngine`/`useGridView` Hooks、TableView 渲染组件和 9 种内建列类型。当前所有编辑器均为 `noopEditor` 占位（`<input type="text">`），无校验、无键盘导航、无 ARIA 标注。Phase 4 使 Grid Engine 从「只读展示」进化为「可读写交互」。

技术前提：`CellEditor`、`ValidatorConfig`、`ValidationResult` 类型已在 Phase 1 定义；TableView 组件在 Phase 3 落地。

## Goals / Non-Goals

**Goals:**
- 替换 9 个 `noopEditor` 为类型对应的真实受控编辑器
- CellEditorScheduler 组件：点击 Cell → 查 Registry → 嵌入编辑器 → onBlur 保存
- 校验管道：`defaultValidators` + `ColumnSchema.validators` 顺序执行
- 键盘导航：箭头键移动焦点、Enter/Esc 编辑/取消、Tab 顺序
- ARIA 标注：`role="grid"`、`aria-rowindex`、`aria-readonly`、`aria-sort` 等

**Non-Goals:**
- 多行编辑（在多个 Cell 间切换编辑状态）— 保持单 Cell 编辑
- 乐观更新（Phase 6 范围）
- Cell 拖拽排序/调整宽度（Phase 7 范围）
- 内联编辑验证 Toast/通知样式 — 使用默认浏览器行为 + ValidationResult 展示

## Decisions

| # | 决策 | 选择 | 备选 | 理由 |
|---|------|------|------|------|
| 1 | 编辑状态位置 | TableView 内部 React state | GridEngine 状态管理 | 编辑是 UI 层行为，非数据层逻辑；保持 GridEngine 纯净 |
| 2 | 编辑器调度 | CellEditorScheduler 组件查 Registry | 行内 switch-case | Registry 已封装 editor 查找，TableView 不需要知道具体类型 |
| 3 | 校验时机 | onBlur 时校验 + Enter 确认 | 实时校验（onChange） | 实时校验在输入过程中体验差；blur 校验够用 |
| 4 | 编辑器 Props | 使用架构定义的 CellEditor 签名 | 自定义接口 | 保持与 ColumnTypeDefinition 一致，未来可扩展 |
| 5 | 键盘导航实现 | TanStack `table.options.state.columnFocused` + 原生 keydown | 自定义 focus manager | 复用 TanStack 已有的 row/cell 模型，避免重复造轮 |
| 6 | ARIA 实现 | 静态标注（一次渲染）+ 动态更新排序状态 | 纯静态 | 排序状态变化时更新 `aria-sort`，其他 ARIA 属性一次性设置 |
| 7 | noopEditor 替换 | 渐进替换：先实现 3 个核心编辑器（text/number/select），再补剩余 6 个 | 全部一步替换 | 降低单次变更风险，快速交付核心交互 |

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 编辑器渲染性能（频繁重渲染） | `React.memo` 包装编辑器组件；单 Cell 编辑状态不会触发全表重渲染 |
| 键盘导航与浏览器默认行为冲突（如箭头键滚动） | `e.preventDefault()` 阻止滚动；Home/End 键仅在表格聚焦时生效 |
| 校验错误阻止编辑退出导致用户困惑 | 校验错误在 Cell 下方显示红色提示；Esc 强制退出编辑（放弃更改） |
| onBlur 与键盘导航的交互时序 | onBlur 延迟执行（`setTimeout(0)`），优先处理键盘事件 |
