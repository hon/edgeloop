## Why

Grid Engine Phase 1（核心类型 + Registry + Adapter）和 Phase 2（GridEngine 状态管理 + Hooks）已完成，9 种内建列类型已注册。当前缺少将 GridEngine 连接到 TanStack Table 渲染的 React 组件——TableView。没有 TableView，业务层无法直接渲染网格，需要每个消费方自行拼装 useReactTable。TableView 组件补全 Phase 3 的核心交付，使业务层可以一行代码渲染完整 Grid。

## What Changes

- 新增 `TableView` React 组件：接收 `GridEngine` 实例和行数据，自动渲染 TanStack `<table>`
- GridStatus 四种状态（loading/error/empty/ready）各自有对应渲染
- 列可见性通过 `ViewSchema.hiddenColumns` 控制
- 排序/过滤委托给 GridEngine（`manualSorting`/`manualFiltering`），TableView 为纯展示层
- 新增 `views/` 目录及桶导出
- 更新 `src/index.ts` 公共 API 导出

## Capabilities

### New Capabilities
- `grid-engine--table-view`: TableView React 组件，将 GridEngine 与 TanStack Table v8 集成的展示层组件

### Modified Capabilities
无（纯新增，不修改已有 capabilities）

## Impact

- `src/shared/grid-engine/src/views/TableView.tsx` — 新增主组件
- `src/shared/grid-engine/src/views/index.ts` — 新增桶导出
- `src/shared/grid-engine/src/index.ts` — 新增 TableView 导出
- `src/shared/grid-engine/test/views/TableView.test.tsx` — 新增组件测试
