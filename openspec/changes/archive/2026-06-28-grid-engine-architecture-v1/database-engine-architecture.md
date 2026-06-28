# EdgeLoop Database Engine Architecture

> **版本：** Draft v0.1
> **作者：** EdgeLoop
> **状态：** Architecture Proposal

---

## 1. 背景

EdgeLoop 中未来会大量使用「表格」，例如：

- 股票实时行情（Watchlist）
- Scanner
- 交易日志
- 交易复盘
- Checklist
- Strategy Library
- Knowledge Base
- AI Skills
- Prompt Library

但是，这些实际上属于两类完全不同的问题：

### 第一类：实时 Grid

**特点：**

- 高频刷新
- 高性能
- 虚拟滚动
- 数万行数据
- Cell 高频更新

**推荐：** Askturret Grid（或其他高性能 Grid）

---

### 第二类：Database

**特点：**

- 自定义列
- 多种字段类型
- 排序
- 过滤
- 分组
- 编辑
- 多 View

**推荐：** TanStack Table

**但是：** TanStack 只是 Table Engine，而不是 EdgeLoop Database。EdgeLoop 应拥有自己的 Database Engine。

---

## 2. 设计目标

Database Layer 不直接依赖 TanStack。

```
Business
    ↓
Database API
    ↓
Database Engine
    ↓
Adapter
    ↓
TanStack
```

而不是：

```
Business
    ↓
TanStack
```

这样未来：

- 更换 Grid Engine
- 增加新 View
- 新字段类型
- 新编辑器

业务代码无需修改。

---

## 3. 整体架构

```
Application
    │
    ▼
Database API
    │
    ▼
Database Engine
    │
    ├──────────────┐
    ▼              ▼
Schema         Registry System
    │              │
    ▼              ▼
Adapter      Renderer / Editor
    │              │
    └──────┬───────┘
           ▼
    TanStack Table
```

---

## 4. 模块划分

```
packages/
    database/
        schema/
            DatabaseSchema.ts
            ColumnSchema.ts
            ViewSchema.ts
        registry/
            ColumnTypeRegistry.ts
            CellRendererRegistry.ts
            CellEditorRegistry.ts
        engine/
            DatabaseEngine.ts
            QueryEngine.ts
        adapters/
            TanStackAdapter.ts
        views/
            TableView.tsx
            BoardView.tsx
            CalendarView.tsx
            GalleryView.tsx
```

---

## 5. Database Schema

Database 描述的是一个数据库。

例如 Trade Log 的 Schema：

```ts
interface DatabaseSchema {
  id: string
  name: string
  columns: ColumnSchema[]
}
```

Trade Log 的 Columns：

- Date
- Symbol
- Direction
- Entry
- Exit
- Risk
- R
- Emotion
- Screenshot
- Review

未来 Knowledge、Strategy、Checklist、Prompt 全部都是 Database。

---

## 6. Column Schema

业务层永远不直接创建 TanStack Column。

**错误方式：**

```ts
columnHelper.accessor(...)
```

**正确方式：**

```ts
const columns = [
  {
    id: "symbol",
    title: "Symbol",
    type: "symbol",
    width: 120,
  },
  {
    id: "entry",
    title: "Entry",
    type: "price",
  },
  {
    id: "review",
    type: "markdown",
  },
]
```

Column Schema 是 EdgeLoop 自己的数据结构。

---

## 7. Column Registry

Column Registry 是整个 Database 的核心。

负责：

- Renderer
- Editor
- Formatter
- Validator
- Sorter
- Filter

例如 `price`：

```
Renderer
Editor
Formatter
Validator
```

注册：

```ts
registerColumnType({
  type: "price",
  renderer: PriceCell,
  editor: PriceEditor,
  formatter: formatPrice,
  validator: validatePrice,
})
```

未来 `checkbox`、`markdown`、`rating`、`emotion`、`strategy`、`screenshot`、`tag`、`formula` 全部通过 Registry 注册。

---

## 8. Renderer

Renderer 决定如何显示。

```
Price     →   12,500
Emotion   →   😊
Rating    →   ★★★★☆
```

Renderer 不负责编辑。

---

## 9. Editor

Editor 决定如何修改数据。

```
Text       →   <Input />
Date       →   <Calendar />
Select     →   <Select />
Tag        →   <Popover />
Checkbox   →   <Checkbox />
```

Editor 推荐全部基于 shadcn/ui。

---

## 10. Formatter

Formatter 负责格式化。

```
12500    →   12,500
0.0234   →   2.34%
Date     →   2026-06-28
```

---

## 11. Validator

负责数据验证。

- Risk：必须 > 0
- Emotion：必须存在
- Entry：不能为空

---

## 12. Database API

业务层只能调用 Database API。

```ts
database.getRows()
database.addRow()
database.deleteRow()
database.addColumn()
database.moveColumn()
database.hideColumn()
database.sort()
database.filter()
database.group()
```

业务层永远不知道 TanStack。

---

## 13. Adapter

Adapter 负责把 EdgeLoop Schema 转换成 TanStack。

```
Column Schema
    ↓
TanStack Column
```

```ts
createTanStackColumns(schema)
```

未来如果更换：

```
TanStack → AG Grid
```

只需要 `AGGridAdapter` 即可，业务层无需修改。

---

## 14. View System

Database 不应该只有 Table。

未来支持：

- Trade Log → **Table**
- Trade Log → **Board**
- Trade Log → **Calendar**
- Trade Log → **Gallery**
- Trade Log → **Timeline**

View 不改变数据，只改变展示方式。

---

## 15. 推荐目录结构

```
database/
    api/
        DatabaseAPI.ts
    engine/
        DatabaseEngine.ts
        QueryEngine.ts
    schema/
        DatabaseSchema.ts
        ColumnSchema.ts
        ViewSchema.ts
    registry/
        ColumnTypeRegistry.ts
        CellRendererRegistry.ts
        CellEditorRegistry.ts
    adapters/
        TanStackAdapter.ts
    views/
        TableView.tsx
        BoardView.tsx
        CalendarView.tsx
        GalleryView.tsx
    hooks/
        useDatabase.ts
        useDatabaseView.ts
```

---

## 16. Registry 与 EdgeLoop 架构保持一致

EdgeLoop 已拥有多个 Registry：

- Indicator Registry
- Factor Registry
- Rule Registry
- Plugin Registry

Database 建议保持一致：

```
ColumnType Registry
    ↓
Renderer / Editor / Formatter / Validator / Sorter / Filter
```

统一采用 Registry 思想。

---

## 17. 与 UI 的关系

职责划分：

```
shadcn/ui
    ↓
基础 UI (Button / Dialog / Input / Calendar / Checkbox / Popover / Tooltip)

TanStack
    ↓
Table Engine (Sorting / Grouping / Filtering / Pagination)

EdgeLoop Database
    ↓
Schema / Registry / Database API / Adapter / View
```

这样：

- UI 可以替换
- Grid 可以替换
- Database 永远不变

---

## 18. 与实时行情 Grid 的关系

EdgeLoop 推荐维护两个不同的系统。

### Real-time Grid

**推荐：** Askturret Grid

**负责：**

- Watchlist
- Scanner
- Order Book
- Tick 数据

**特点：** 高频刷新、Virtual Scroll、性能优先

### Database

**推荐：** TanStack Table

**负责：**

- 交易日志
- 复盘
- Checklist
- Knowledge
- Strategy
- Prompt Library

**特点：** 数据管理、自定义字段、编辑、排序、分组、多 View

---

## 19. 总结

EdgeLoop 的核心不是 TanStack，也不是任何具体的 Grid 组件。

真正的核心应是 Database Engine：

```
Database
    ↓
Schema
    ↓
ColumnType Registry
    ↓
Renderer / Editor / Formatter
    ↓
Adapter
    ↓
TanStack Table
```

这种设计具有以下优势：

- 业务层与 UI 引擎解耦
- 可替换底层 Table/Grid 实现
- 字段能力可注册、可扩展
- 与 EdgeLoop 现有 Registry 架构保持一致
- 为未来支持 Board、Calendar、Gallery、Timeline 等多视图奠定基础
- 更接近 Notion、Airtable 等现代 Database 产品的设计理念，而不是传统 Excel 或 CRUD Table
