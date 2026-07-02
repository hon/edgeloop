## Context

Grid Engine 当前 `ColumnSchema` 是扁平数组，每列独立定义，不感知彼此的逻辑归属。`TableView` 渲染单层表头。TanStack Table v8 原生支持嵌套 `ColumnDef[]`（header groups），但 Grid Engine 的 TanStackAdapter 目前仅做 `columns.map()` 的一对一转换，未利用此能力。

现有的 `ColumnSchema`：
```ts
interface ColumnSchema {
  id: string
  title: string
  type: ColumnTypeName
  width?: number
  // ... 但没有任何分组字段
}
```

## Goals / Non-Goals

**Goals:**

- 在 `ColumnSchema` 增加轻量分组字段，表达"这些列属于同一个逻辑区块"
- `TanStackAdapter` 按 `groupId` 分组，输出 TanStack 嵌套 `ColumnDef[]`（自动获得多级表头渲染）
- 所有改动向后兼容——`groupId` 可选，不设 = 原行为
- `TableView` 无代码改动（TanStack 原生渲染嵌套表头）

**Non-Goals:**

- 不搞递归树状列组（目前只有一层分组需求）
- 不做列组的折叠/展开交互（留给未来）
- 不做 Board/Calendar 等其他视图的按组排列（Phase 5 范畴）
- 不改变 `GridSchema.columns` 的扁平结构

## Decisions

### 1. 用 `groupId: string` 平铺标记，而非 `ColumnGroup[]` 嵌套结构

**方案 A（选中）：`groupId` 引用标记**
```ts
interface ColumnSchema {
  // ...现有字段
  groupId?: string
  groupTitle?: string
}
```
- 列之间互不嵌套，`GridSchema.columns` 保持扁平
- 一个列只属于一个组（不支持多层级组）
- 通过同一 `groupId` 的列按 `groupId` 分组生成嵌套表头

**方案 B（放弃）：递归 `ColumnGroup` 树**
```ts
interface ColumnGroup {
  id: string
  title: string
  children: (ColumnSchema | ColumnGroup)[]
}
```
- 复杂度高，当前只需一层分组
- 会改变 `GridSchema.columns` 结构，破坏向后兼容

**方案 C（放弃）：在 ViewSchema 层声明分组**
- 分组是列的固有语义属性，不是视图配置
- 其他视图（Board/Calendar）也需要读取分组信息

### 2. Adapter 按 groupId 输出嵌套 ColumnDef[]

TanStack v8 原生支持 `columns` 嵌套数组——`ColumnDef` 有 `columns?: ColumnDef[]` 字段。Adapter 的逻辑：

```
输入: ColumnSchema[] (扁平)
→ 按 groupId 分组
→ 构造 (group-header + children) 的嵌套 ColumnDef[]
→ 输出: ColumnDef[] (含嵌套)
```

### 3. groupTitle 只在分组第一个列上设置

`groupTitle` 是组标题，设计上只在同一 `groupId` 的首个列上设置有效值，其余列无需重复。Adapter 遇到 `groupId` 时提取首个列的 `groupTitle` 作为组表头文本。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| TanStack 嵌套列头在复杂表格中可能影响列宽计算 | 保持现有 `size`/`minSize`/`maxSize` 设置，验证现有表格渲染正常 |
| 无 `groupId` 校验——两个同名 `groupId` 不会报错 | 内部有意义的组名应由业务层保证一致性，引擎不做验证（YAGNI） |
| 多层分组需求可能出现 | 当前方案只支持一层，多层时可升级到 `ColumnGroup` 树，但不破坏已有 schema |
