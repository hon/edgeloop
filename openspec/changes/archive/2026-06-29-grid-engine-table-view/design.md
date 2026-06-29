## Context

Grid Engine Phase 1（核心类型 + ColumnType Registry + TanStack Adapter）和 Phase 2（GridEngine 状态管理 + `useGridEngine`/`useGridView` Hooks）已完成。现有架构中，GridEngine 管理数据获取、排序、过滤、分组的计算逻辑，ColumnType Registry 提供列类型的 renderer/formatter/sorter。Phase 3 需要 TableView 组件将 GridEngine 的计算结果连接到 TanStack Table v8 渲染管线。

当前缺少一个标准 React 组件来消费 `GridEngine` 实例并渲染 `<table>`——每个消费方都需要自己调用 `useReactTable`、拼接 ColumnDef、处理状态切换。TableView 组件封装这些重复逻辑。

## Goals / Non-Goals

**Goals:**
- 提供 `TableView<TData>` React 组件，接收 `engine: GridEngine<TData>` 和 `rows: TData[]` 渲染完整表格
- GridStatus 四种状态（loading/error/empty/ready）各有对应 UI
- 列可见性通过 `ViewSchema.hiddenColumns` 控制 TanStack 列隐藏
- 排序/过滤委托给 GridEngine（`manualSorting: true`），TableView 为纯展示层
- 支持独立 `rows` prop 用于脱离 GridEngine 的纯展示场景
- 组件测试覆盖全部 GridStatus 状态 + 列可见性

**Non-Goals:**
- 编辑模式（Phase 4 范围）
- 多 View 切换渲染（Board/Calendar/Gallery/Timeline，Phase 5 范围）
- 乐观更新（Phase 6 范围）
- CSV 导出/持久化（Phase 7 范围）

## Decisions

| # | 决策 | 选择 | 备选 | 理由 |
|---|------|------|------|------|
| 1 | 排序/过滤所有权 | GridEngine（manualSorting/manualFiltering） | TanStack 客户端模式 | GridEngine 已是排序/过滤的单一真相来源；双向同步容易不一致 |
| 2 | 列隐藏控制 | ViewSchema.hiddenColumns → column.toggleVisibility() | TanStack 自有 columnVisibility 状态 | GridEngine 的 ViewSchema 是持久化的配置来源，TableView 读取后写回 TanStack |
| 3 | Cell 渲染 | 委托 columnTypeDef.renderer | 行内 switch-case | Registry 已封装渲染逻辑，TableView 不需要知道具体类型 |
| 4 | 状态组件 | 内联纯文本（loading spinner、error banner、empty state） | 导入 shared/ui | grid-engine 当前无 shared/ui 依赖，Phase 3 保持零新增依赖 |
| 5 | 表格样式 | CSS class names（`ge-table`、`ge-th`、`ge-td`）| CSS-in-JS / Tailwind | 最小依赖原则；消费方通过 className prop 自定义样式 |
| 6 | 独立 rows prop | 支持 `TableView rows={data} columns={schema.columns}` 无 engine 调用 | 强制 engine 参数 | 支持纯展示场景（如导出预览），降低采用门槛 |

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| TanStack `useReactTable` 与 GridEngine 排序状态不同步 | TableView 在 `rows` 变化时重新创建 table instance；`manualSorting: true` 确保 TanStack 不覆盖 GridEngine 状态 |
| 列隐藏通过 `column.toggleVisibility()` 可能覆盖 engine 状态 | TableView 仅在挂载时从 engine.getCurrentView() 读取 hiddenColumns，不写回（one-way sync） |
| 大量行数据渲染性能（>10k rows） | Phase 3 暂不处理，已在 Phase 7 规划；ponytail 标注 `rows.length > threshold` 时的虚拟滚动路径 |
