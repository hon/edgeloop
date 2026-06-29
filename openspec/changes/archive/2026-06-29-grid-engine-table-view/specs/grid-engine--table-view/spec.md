# Grid Engine — TableView

> TableView React 组件规范：将 GridEngine 与 TanStack Table v8 集成。

## ADDED Requirements

### Requirement: TableView renders loading state

The TableView SHALL render a loading indicator when `engine.status.type === 'loading'`.

#### Scenario: Loading state during initial fetch

- **WHEN** GridEngine status is `{ type: 'loading' }`
- **THEN** TableView renders a `<div>` with class `ge-loading` containing "加载中..."

#### Scenario: Loading state during reload

- **WHEN** `engine.reload()` is called and status transitions back to `'loading'`
- **THEN** TableView re-renders the loading indicator

### Requirement: TableView renders error state

The TableView SHALL render an error banner with retry button when `engine.status.type === 'error'`.

#### Scenario: Error state with retry

- **WHEN** GridEngine status is `{ type: 'error', error: Error, retry: Function }`
- **THEN** TableView renders a `<div>` with class `ge-error` containing the error message and a "重试" button
- **AND** clicking the retry button calls `engine.reload()`

### Requirement: TableView renders empty state

The TableView SHALL render an empty state message when `engine.status.type === 'empty'`.

#### Scenario: Empty state with custom message

- **WHEN** GridEngine status is `{ type: 'empty', message: '暂无数据' }`
- **THEN** TableView renders a `<div>` with class `ge-empty` containing the message text

### Requirement: TableView renders data table

The TableView SHALL render a TanStack `<table>` when `engine.status.type === 'ready'`, converting `ColumnSchema[]` to `ColumnDef[]` via `createTanStackColumns` adapter.

#### Scenario: Ready state renders column headers

- **WHEN** GridEngine status is `{ type: 'ready', rows: [...] }` with schema having columns `[{id:'col1',title:'列1'}, {id:'col2',title:'列2'}]`
- **THEN** TableView renders `<th>` elements with text "列1" and "列2"

#### Scenario: Ready state renders row data

- **WHEN** rows array contains 2 items
- **THEN** TableView renders 2 `<tr>` elements (one per row) with matching `<td>` cells

#### Scenario: Cell content uses ColumnTypeRegistry renderer

- **WHEN** a column has type `'text'` with value `"hello"`
- **THEN** the corresponding `<td>` contains `"hello"`

### Requirement: TableView supports hidden columns

The TableView SHALL hide columns listed in the current view's `hiddenColumns` array.

#### Scenario: Column hidden via ViewSchema

- **WHEN** `engine.getCurrentView().hiddenColumns` includes `'col2'`
- **THEN** the `<th>` for col2 and its corresponding `<td>`s are not rendered
- **AND** `<th>` for col1 is still visible

#### Scenario: No hidden columns renders all columns

- **WHEN** `engine.getCurrentView().hiddenColumns` is undefined or empty
- **THEN** all schema columns are rendered

### Requirement: TableView supports standalone rows prop

The TableView SHALL accept `rows` and `columns` props directly, without requiring a GridEngine instance, for pure-display scenarios.

#### Scenario: Standalone mode renders data

- **WHEN** `TableView` is called with `rows={[{id:1,name:'A'}]}` and `columns={[{id:'name',title:'Name',type:'text'}]}`
- **THEN** TableView renders a `<th>` with "Name" and a `<td>` with "A"

#### Scenario: Standalone mode uses ready status rendering

- **WHEN** rows array is empty in standalone mode
- **THEN** TableView renders the empty state with default message

### Requirement: TableView applies CSS class names

The TableView SHALL apply CSS class names `ge-table`, `ge-th`, `ge-td`, `ge-header-row`, `ge-body-row` to the respective elements for external styling.

#### Scenario: CSS classes present

- **WHEN** TableView renders in ready state
- **THEN** `<table>` has class `ge-table`, `<th>` elements have class `ge-th`, `<td>` elements have class `ge-td`
- **AND** header `<tr>` has class `ge-header-row`, body `<tr>` elements have class `ge-body-row`

### Requirement: TableView uses manual sorting mode

The TableView SHALL configure TanStack Table with `manualSorting: true` to delegate sorting to GridEngine.

#### Scenario: Column header click does not change order

- **WHEN** user clicks a column header in TableView
- **THEN** TanStack does not re-sort rows internally (sorting is handled by GridEngine)
