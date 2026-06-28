# ColumnType Registry

> 对应源码: `src/shared/grid-engine/src/registry/`
> 架构文档: `openspec/specs/global/grid-engine-architecture.md` §7

## ADDED Requirements

### Requirement: 注册列类型

系统 SHALL 提供 `registerColumnType(def: ColumnTypeDefinition): void` 函数，将列类型定义注册到全局 Registry。

`ColumnTypeDefinition` MUST 包含：
- `type: ColumnTypeName` — 类型名称
- `renderer: CellRenderer` — 渲染函数，返回 `ReactNode`
- `editor: CellEditor` — 编辑函数，返回 `ReactNode`（Phase 1 可提供 noop editor）
- `formatter: CellFormatter` — 格式化函数，返回 `string`

`ColumnTypeDefinition` MAY 包含：
- `defaultValidators?: ValidatorConfig[]` — 默认校验规则
- `sorter?: CellSorter` — 自定义排序比较器
- `filterMatcher?: CellFilterMatcher` — 自定义过滤匹配器

#### Scenario: 注册自定义列类型

- **WHEN** 调用 `registerColumnType({ type: 'emotion', renderer: ..., editor: ..., formatter: ... })`
- **THEN** 该类型可通过 `getColumnType('emotion')` 查询到

#### Scenario: 重复注册相同类型

- **WHEN** 对已注册的 `type` 再次调用 `registerColumnType()`
- **THEN** 抛出 `Error('Column type "emotion" is already registered')`

### Requirement: 查询列类型

系统 SHALL 提供 `getColumnType(type: ColumnTypeName): ColumnTypeDefinition | undefined` 函数。

#### Scenario: 查询已注册类型

- **WHEN** 调用 `getColumnType('price')`
- **THEN** 返回 `price` 类型的 `ColumnTypeDefinition`

#### Scenario: 查询未注册类型

- **WHEN** 调用 `getColumnType('unknown_type')`
- **THEN** 返回 `undefined`

### Requirement: 列出所有注册类型

系统 SHALL 提供 `getRegisteredTypes(): ColumnTypeName[]` 函数。

#### Scenario: 列出已注册类型

- **WHEN** 已注册 `text`、`number`、`price` 三种类型后调用
- **THEN** 返回 `['text', 'number', 'price']`

### Requirement: 检查类型是否注册

系统 SHALL 提供 `isColumnTypeRegistered(type: ColumnTypeName): boolean` 函数。

#### Scenario: 检查已注册类型

- **WHEN** 调用 `isColumnTypeRegistered('text')`
- **THEN** 返回 `true`

#### Scenario: 检查未注册类型

- **WHEN** 调用 `isColumnTypeRegistered('unknown')`
- **THEN** 返回 `false`

### Requirement: 内建列类型自动注册

系统 SHALL 在 `@hon/edgeloop/grid-engine` 包被 import 时自动注册 9 种内建列类型：

| 类型 | Renderer | Formatter | Sorter |
|------|----------|-----------|--------|
| `text` | `String(value)` | `String(value)` | `String.localeCompare` |
| `number` | `String(value)` | `Number.toLocaleString()` | `(a, b) => a - b` |
| `price` | 带正负色标注 | `formatPrice(v, { decimals: 2 })` | `(a, b) => a - b` |
| `date` | `String(value)` | `new Date(v).toLocaleDateString()` | 时间戳比较 |
| `select` | `String(value)` | `String(value)` | `String.localeCompare` |
| `checkbox` | ☑/☐ 图标 | `value ? '是' : '否'` | boolean 比较 |
| `rating` | 星级图标 | `'★'.repeat(v)` | `(a, b) => a - b` |
| `tag` | Badge 组件 | `String(value)` | `String.localeCompare` |
| `link` | `<a>` 标签 | `String(value)` | `String.localeCompare` |

#### Scenario: 包被 import 后内建类型可用

- **WHEN** `import '@hon/edgeloop/grid-engine'`
- **THEN** `getRegisteredTypes()` 返回包含 `'text'`、`'number'`、`'price'`、`'date'`、`'select'`、`'checkbox'`、`'rating'`、`'tag'`、`'link'` 的数组
