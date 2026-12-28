# Grid Engine — Edit Mode

> Cell 编辑模式、CellEditorScheduler 调度器、9 种内建 CellEditor、校验管道执行。

## Purpose

Grid Engine 单元格编辑模式、编辑器实现与校验管线。

## Requirements

### Requirement: Cell click enters edit mode

The system SHALL enter edit mode when a user clicks on a cell whose column type has an editor registered.

#### Scenario: Click on editable cell

- **WHEN** user clicks on a cell in the TableView
- **THEN** the cell enters edit mode, replacing the rendered value with the CellEditor component
- **AND** the editor receives the current cell value via `value` prop

#### Scenario: Click on non-editable cell

- **WHEN** user clicks on a cell whose column type has `editor: undefined` or `editor: noopEditor`
- **THEN** the cell does NOT enter edit mode

### Requirement: Edit mode exits on blur

The system SHALL exit edit mode and save the value when the editor loses focus.

#### Scenario: Blur saves value

- **WHEN** user edits a cell value and clicks outside the editor
- **THEN** the editor fires `onBlur`, edit mode exits, and the cell shows the new value

#### Scenario: Escape cancels edit

- **WHEN** user presses `Escape` while in edit mode
- **THEN** the editor fires `onCancel`, edit mode exits without saving, and cell reverts to previous value

### Requirement: CellEditor implementations

The system SHALL provide real CellEditor implementations for all 9 built-in column types, replacing `noopEditor`.

#### Scenario: text editor renders `<input type="text">`

- **WHEN** a `text` type cell enters edit mode
- **THEN** a `<input type="text">` element is displayed with the current value

#### Scenario: number editor renders `<input type="number">`

- **WHEN** a `number` type cell enters edit mode
- **THEN** a `<input type="number">` element is displayed with the current numeric value
- **AND** `onChange` fires `parseFloat(e.target.value)` converting string to number

#### Scenario: price editor renders `<input type="number" step="0.01">`

- **WHEN** a `price` type cell enters edit mode
- **THEN** a `<input type="number" step="0.01">` element is displayed

#### Scenario: checkbox editor renders native checkbox

- **WHEN** a `checkbox` type cell enters edit mode
- **THEN** a `<input type="checkbox">` element is displayed with current boolean value

#### Scenario: select editor renders `<select>`

- **WHEN** a `select` type cell enters edit mode
- **THEN** a `<select>` element is displayed with the current value selected

#### Scenario: date editor renders `<input type="date">`

- **WHEN** a `date` type cell enters edit mode
- **THEN** a `<input type="date">` element is displayed

#### Scenario: rating editor renders star selector

- **WHEN** a `rating` type cell enters edit mode
- **THEN** a row of 5 clickable star elements is displayed
- **AND** clicking a star sets the rating value (1-5)

#### Scenario: tag editor renders `<input type="text">`

- **WHEN** a `tag` type cell enters edit mode
- **THEN** a `<input type="text">` element is displayed with the current value

#### Scenario: link editor renders `<input type="url">`

- **WHEN** a `link` type cell enters edit mode
- **THEN** a `<input type="url">` element is displayed with the current value

### Requirement: Validation pipeline

The system SHALL execute validation rules when a cell edit is confirmed (on blur or Enter).

#### Scenario: Validation passes

- **WHEN** user edits a cell with `{ rule: 'required', message: '不能为空' }` and enters a non-empty value
- **THEN** validation passes and the value is saved

#### Scenario: Validation fails shows error

- **WHEN** user clears a required field and blurs
- **THEN** validation fails with error message "不能为空"
- **AND** an error indicator is shown near the cell
- **AND** the value is NOT saved

#### Scenario: Multiple validators execute in order

- **WHEN** a column has `[{ rule: 'required' }, { rule: 'positive' }]`
- **AND** user enters `-5`
- **THEN** `required` passes, `positive` fails
- **AND** the error message from `positive` is displayed

### Requirement: Required validator

The system SHALL provide a built-in `required` validator that checks the value is not empty/null/undefined.

#### Scenario: required detects empty string

- **WHEN** `required` validator runs on value `''`
- **THEN** validation returns `{ valid: false, errors: [{ rule: 'required', message: '不能为空' }] }`

### Requirement: Positive validator

The system SHALL provide a built-in `positive` validator that checks numeric values are > 0.

#### Scenario: positive detects non-positive

- **WHEN** `positive` validator runs on value `0`
- **THEN** validation returns `{ valid: false, errors: [{ rule: 'positive', message: '必须大于 0' }] }`
