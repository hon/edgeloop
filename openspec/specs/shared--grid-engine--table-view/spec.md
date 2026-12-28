# Grid Engine — TableView

> TableView React 组件规范：将 GridEngine 与 TanStack Table v8 集成。

## Purpose

Grid Engine TableView 的状态渲染、列控制、排序与无障碍集成。

## Requirements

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

### Requirement: Cell click enters edit mode (replaces noopEditor)

**MODIFIED**: The TableView SHALL enter edit mode when a user clicks on a cell whose column type has an editor registered. The previous behavior used `noopEditor` which was inert.

#### Scenario: Click on editable cell activates editor

- **WHEN** user clicks on a cell whose column type has a real editor (e.g., `text`, `number`, `select`)
- **THEN** the cell enters edit mode
- **AND** the CellEditorScheduler renders the corresponding editor component
- **AND** the editor receives the current cell value

#### Scenario: Click on cell with noopEditor is inert

- **WHEN** user clicks on a cell whose column type has `editor: undefined`
- **THEN** the cell does NOT enter edit mode
- **AND** no editor is rendered

### Requirement: Keyboard navigation in TableView

**MODIFIED**: The TableView SHALL support keyboard navigation for cell movement and editing commands.

#### Scenario: Arrow keys move focus between cells

- **WHEN** focus is on a cell and user presses ArrowDown
- **THEN** focus moves to the cell below
- **WHEN** user presses ArrowUp
- **THEN** focus moves to the cell above
- **WHEN** user presses ArrowLeft
- **THEN** focus moves to the cell to the left
- **WHEN** user presses ArrowRight
- **THEN** focus moves to the cell to the right

#### Scenario: Enter enters edit mode on focused cell

- **WHEN** a cell has keyboard focus and user presses Enter
- **THEN** the cell enters edit mode
- **AND** the CellEditor is rendered

#### Scenario: Tab moves focus to next focusable element

- **WHEN** user presses Tab while on a grid cell
- **THEN** focus moves to the next focusable element outside the grid
- **WHEN** user presses Tab while on a grid cell that contains a focusable element (e.g., checkbox, link)
- **THEN** focus moves into that element first

#### Scenario: Escape exits edit mode without saving

- **WHEN** a cell is in edit mode and user presses Escape
- **THEN** edit is cancelled
- **AND** focus returns to the cell
- **AND** the previous value is restored

### Requirement: ARIA attributes for accessibility

**MODIFIED**: The TableView SHALL render ARIA attributes for screen reader compatibility.

#### Scenario: grid role on table

- **WHEN** TableView renders a `<table>` element in ready state
- **THEN** the `<table>` has `role="grid"`

#### Scenario: Column headers have role

- **WHEN** TableView renders `<th>` elements
- **THEN** each `<th>` has `role="columnheader"`

#### Scenario: Rows have aria-rowindex

- **WHEN** TableView renders a body `<tr>`
- **THEN** it has `aria-rowindex` attribute set to the row's actual index

#### Scenario: Cells have gridcell role

- **WHEN** TableView renders `<td>` elements in body rows
- **THEN** each `<td>` has `role="gridcell"`
- **AND** non-editable cells have `aria-readonly="true"`

#### Scenario: Sortable headers have aria-sort

- **WHEN** a sortable column header is clicked and sorted ascending
- **THEN** the `<th>` element has `aria-sort="ascending"`
- **WHEN** sorted descending
- **THEN** the `<th>` element has `aria-sort="descending"`
- **WHEN** not sorted
- **THEN** `<th>` has no `aria-sort` attribute (or `aria-sort="none"`)
