## MODIFIED Requirements

### Requirement: 共享组件 — RulePicker

共享包 SHALL 提供 `RulePicker` 组件，用于从规则列表中选择一条或多条规则进行 AND 组合扫描。

#### Scenario: 加载状态

- **WHEN** 传入 `loading: true`
- **THEN** 显示加载提示，不可选择

#### Scenario: 选择规则

- **WHEN** 用户点击某条规则
- **THEN** 该规则的选中状态切换（勾选/取消），调用 `onSelect(selectedIds[])` 回调，传入所有当前勾选的规则 ID 数组

#### Scenario: 空列表

- **WHEN** 传入空数组
- **THEN** 显示"暂无可用规则"提示

#### Scenario: 多选

- **WHEN** 用户依次点击两条规则
- **THEN** 两条规则同时处于勾选状态，`onSelect` 回调传入包含两个 ID 的数组

#### Scenario: 取消选择

- **WHEN** 用户点击已勾选的规则
- **THEN** 该规则取消勾选，`onSelect` 回调传入剩余已勾选的 ID 数组
