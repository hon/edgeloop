## Context

Grid Engine 当前的 `ColumnSchema` 只有展示属性（title、width、align）和行为属性（sortable、filterable、editable），缺少**帮助/说明**字段。用户在交易台账和历史记录页面看到列名（如"盈亏"）时，无法通过界面获得列含义的解释。

同时，第一个消费者 `TradingHistoryPage` 直接使用 `TableView` 独立模式（不传 engine），跳过了 `useGridEngine` 的完整通路——没有 loading/error/empty 状态管理，没有 `dataFetcher` 通道，无法平滑过渡到真实 API。

## Goals / Non-Goals

**Goals:**
- `ColumnSchema` 新增 `description` 可选字段，向后兼容
- 表头渲染 tooltip：`description` 存在时显示提示图标 + hover 文本
- `TradingHistoryPage` 从独立模式改为 `useGridEngine` 通路
- 两个页面列定义补充 `description`

**Non-Goals:**
- 不引入第三方 tooltip 库（用原生 `title` 或简单 CSS tooltip）
- 不改动 `GridEngineOptions`、`GridEngine` 接口或数据流架构
- 不做搜索/筛选逻辑的重构—页面级搜索保持不动
- 不引入真实 API 调用（仍用 mock 数据，但通路已打通）

## Decisions

### 1. Tooltip 渲染方式：原生 `title` 属性

| 方案 | 优缺点 |
|------|--------|
| 原生 `<span title="...">` | 实现最简单，浏览器自带延迟显示，零依赖 |
| CSS tooltip（`:hover` + `::after`） | 可定制样式，但需要额外 CSS 和定位逻辑 |
| 第三方库（Tippy.js、Floating UI） | 功能丰富，但增加依赖和包体积 |

**决定：** 先走原生 `title` 属性。理由：
- 当前只需要纯文本提示，不需要富内容
- 零依赖，改动量最小（1 行代码）
- 将来需要富 tooltip 时可升级，不影响 ColumnSchema 字段定义

### 2. 渲染位置：TanStackAdapter vs TableView

`TanStackAdapter.createColumnDef()` 中的 `header` 函数是渲染列头的唯一位置，在此处直接返回带 `title` 的 span 最简洁。

```tsx
// TanStackAdapter.ts — header 渲染
header: () => col.description
  ? React.createElement('span', { title: col.description }, col.title)
  : col.title,
```

### 3. TradingHistoryPage 改用 useGridEngine

当前页面架构：
```
mockTradeData → search/filter → pagedRows → TableView(独立模式)
```

改为：
```tsx
const schema: GridSchema<TradeRecord> = { id, name, columns, views }

const { engine, rows, status, reload } = useGridEngine(schema, {
  dataFetcher: () => Promise.resolve(mockTradeData),
})

// 页面级搜索/筛选/分页在 rows 之上不变
const filtered = useMemo(() => filter(rows, search, sideFilter), [rows, search, sideFilter])
const pagedRows = useMemo(() => paginate(filtered, page), [filtered, page])

// TableView 传 engine → 自动获得 loading/error/empty 状态管理
<TableView engine={engine} rows={pagedRows} columns={schema.columns} />
```

关键点：
- `dataFetcher` 仍是 mock，但替换为真实 API 调用时只需改这一个函数
- `useGridEngine` 管理 loading/error/empty 状态
- 页面级搜索/筛选/分页在 engine 的 `rows` 之上叠加，互不干扰
- 将来搜索下沉到 engine 时，只需将 search 状态映射为 `filter()` 调用

### 4. TradingLedgerPage 只加 description，不改通路

台账页面当前也是独立模式，但它的月份筛选逻辑和"增加记录"按钮属于独特功能，不适合硬套 `useGridEngine`。只补充列 `description`。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 原生 `title` 在移动端不工作 | 移动端目前无使用场景，后续可升级为 CSS tooltip |
| `useGridEngine` 增加页面渲染复杂度 | 改动仅限 TradingHistoryPage，不影响其他页面；保持了搜索/筛选的现有逻辑不变 |
| `useGridEngine` 的 `dataFetcher` 仍返回 mock | 这是过渡状态——API 就绪后只需替换 `dataFetcher` 实现，通路已打通 |
