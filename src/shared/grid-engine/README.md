# @hon/edgeloop/grid-engine

Grid Engine — EdgeLoop 数据管理网格的统一抽象层。在 TanStack Table v8 之上提供自有 Schema/Registry/Adapter 体系，实现业务层声明列意图、引擎负责渲染的分离。

## 快速开始

```bash
pnpm --filter @hon/edgeloop/grid-engine install
pnpm --filter @hon/edgeloop/grid-engine test
pnpm --filter @hon/edgeloop/grid-engine typecheck
```

### 声明 Grid Schema

```tsx
import { createGridEngine, useGridEngine, type GridSchema } from '@hon/edgeloop/grid-engine'

const schema: GridSchema<TradeLog> = {
  id: 'trade-log',
  name: '交易日志',
  columns: [
    { id: 'symbol', title: 'Symbol', type: 'symbol', width: 120 },
    { id: 'entry',  title: 'Entry',  type: 'price' },
    { id: 'review', title: 'Review', type: 'markdown' },
  ],
  views: [
    { id: 'table', name: '表格', type: 'table' },
    { id: 'board', name: '看板', type: 'board' },
  ],
}
```

### 在 React 中使用

```tsx
function TradeLogGrid() {
  const { engine, rows, status, reload } = useGridEngine(schema, {
    dataFetcher: () => orchAPI.getTradeLogs(),
    dataMutator: {
      addRow: (row) => orchAPI.addTradeLog(row),
      updateRow: (id, changes) => orchAPI.updateTradeLog(id, changes),
      deleteRow: (id) => orchAPI.deleteTradeLog(id),
    },
  })

  if (status.type === 'loading') return <Spinner />
  if (status.type === 'error') return <ErrorBanner error={status.error} onRetry={reload} />

  return <TableView engine={engine} rows={rows} />
}
```

### 注册自定义列类型

```tsx
import { registerColumnType } from '@hon/edgeloop/grid-engine'

registerColumnType({
  type: 'emotion',
  renderer: ({ value }) => <span>{emotionToEmoji(value)}</span>,
  editor: ({ value, onChange }) => <EmotionPicker value={value} onChange={onChange} />,
  formatter: (value) => emotionToEmoji(value),
})
```

## API 概览

### 核心类型

| 导出 | 说明 |
|------|------|
| `GridSchema<TData>` | 网格描述（id, name, columns, views） |
| `ColumnSchema` | 列定义（id, title, type, width...） |
| `ViewSchema` | 视图定义（type, sort, filter, hiddenColumns） |
| `GridStatus` | 状态联合（loading / error / empty / ready） |
| `GridEngine<TData>` | 引擎实例接口 |
| `GridEngineOptions<TData>` | 引擎配置选项 |

### Registry

| 导出 | 说明 |
|------|------|
| `registerColumnType(def)` | 注册列类型 |
| `getColumnType(type)` | 查询列类型 |
| `getRegisteredTypes()` | 列出所有已注册类型 |
| `isColumnTypeRegistered(type)` | 检查类型是否已注册 |

### 引擎与 Hooks

| 导出 | 说明 |
|------|------|
| `createGridEngine(schema, options)` | 创建 Grid Engine 实例 |
| `useGridEngine(schema, options)` | 绑定 Engine 到 React 组件 |
| `useGridView(engine)` | 管理视图切换/排序/过滤 |

### Views

| 导出 | 说明 |
|------|------|
| `TableView<TData>` | 表格渲染组件，集成 TanStack Table v8，处理 GridStatus 四种状态 |
| `TableViewProps<TData>` | TableView 组件属性类型 |
| `CellEditorScheduler` | 编辑调度器：根据列类型查找编辑器并渲染 |
| `useEditState` | Hook：管理 Cell 编辑状态（enterEdit / exitEdit / cancelEdit） |

### 校验

| 导出 | 说明 |
|------|------|
| `executeValidators(validators, value)` | 顺序执行校验规则列表，返回 ValidationResult |
| `registerValidator(rule, handler)` | 注册自定义校验处理器 |

### 内建列类型

`text`, `number`, `price`, `date`, `select`, `checkbox`, `rating`, `tag`, `link`

> 使用 `TableView` 组件渲染时，需传入 `columns={schema.columns}` 和 `rows` 数据。
> 与 `useGridEngine` 配合使用效果最佳。
> 将列设为 `editable: true` 即可启用 Cell 编辑功能。

## 关联文档

- [Grid Engine 架构设计](../../../../openspec/specs/global/grid-engine-architecture.md)
- [系统架构总览](../../../../openspec/specs/global/architecture-overview.md)
