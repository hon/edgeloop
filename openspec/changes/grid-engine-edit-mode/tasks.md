## 1. Edit State Management

- [x] 1.1 Create `useEditState` hook: track `editCell: { rowIndex: number; columnId: string } | null`, provide `enterEdit`, `exitEdit`, `cancelEdit`
- [x] 1.2 Wire editCell state into TableView: cell click → enterEdit, blur → exitEdit, Esc → cancelEdit

## 2. CellEditorScheduler

- [x] 2.1 Create `CellEditorScheduler` component: receives column type, looks up editor from ColumnTypeRegistry, renders editor with value + onChange + onBlur + onCancel props
- [x] 2.2 Embed CellEditorScheduler in TableView cell rendering: when `editCell` matches current cell, replace cell content with scheduler

## 3. Validation Pipeline

- [x] 3.1 Create `executeValidators(validators: ValidatorConfig[], value: unknown): ValidationResult` function
- [x] 3.2 Create built-in validators: `required` (non-empty), `positive` (numeric > 0)
- [x] 3.3 Integrate validation into edit save flow: on blur → validate → if valid save value via engine.onChange callback, if invalid show error indicator

## 4. CellEditor Implementations

- [x] 4.1 Replace `noopEditor` in text type with `<input type="text">` editor
- [x] 4.2 Replace `noopEditor` in number type with `<input type="number">` editor
- [x] 4.3 Replace `noopEditor` in select type with `<select>` editor
- [x] 4.4 Replace `noopEditor` in checkbox type with `<input type="checkbox">` editor
- [x] 4.5 Replace `noopEditor` in date type with `<input type="date">` editor
- [x] 4.6 Replace `noopEditor` in price type with `<input type="number" step="0.01">` editor
- [x] 4.7 Replace `noopEditor` in rating type with star clickable editor (1-5)
- [x] 4.8 Replace `noopEditor` in tag type with `<input type="text">` editor
- [x] 4.9 Replace `noopEditor` in link type with `<input type="url">` editor

## 5. Keyboard Navigation

- [x] 5.1 Add `onKeyDown` handler to TableView body rows for Arrow keys, Enter, Esc, Tab
- [x] 5.2 Implement cell focus tracking: `focusedCell` state synced with keyboard navigation
- [x] 5.3 Wire Enter key: if focused cell not editing → enterEdit; if editing → confirm edit
- [x] 5.4 Wire Esc key: if editing → cancelEdit (revert value)

## 6. ARIA Accessibility

- [x] 6.1 Add `role="grid"` to `<table>`, `role="columnheader"` to `<th>`, `role="gridcell"` to editable `<td>`
- [x] 6.2 Add `aria-rowindex` to body `<tr>` elements
- [x] 6.3 Add `aria-readonly="true"` to non-editable `<td>` elements
- [x] 6.4 Add `aria-sort` to `<th>` elements based on current sort state

## 7. Testing

- [x] 7.1 Test edit state hook: enterEdit, exitEdit, cancelEdit transitions
- [x] 7.2 Test CellEditorScheduler: renders correct editor per type
- [x] 7.3 Test validation pipeline: required validator, positive validator, multiple validators
- [x] 7.4 Test keyboard navigation: arrow keys move focus, Enter/Esc edit/cancel
- [x] 7.5 Test ARIA attributes render correctly
- [x] 7.6 Test editor implementations: each editor renders and fires onChange
