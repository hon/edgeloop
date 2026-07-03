## ADDED Requirements

### Requirement: 列拖拽调整宽度
系统 SHALL 支持用户通过拖拽表头列分割线来调整列宽度。

#### Scenario: 鼠标悬停显示调整光标
- **WHEN** 鼠标指针悬停在表头列右侧边缘附近（resize handle 区域）
- **THEN** 光标变为 `col-resize`

#### Scenario: 拖拽调整列宽
- **WHEN** 用户在 resize handle 上按下鼠标左键并水平拖拽
- **THEN** 列宽度实时跟随鼠标移动而改变，同一列组内的其他列宽不变

#### Scenario: 释放锁定列宽
- **WHEN** 用户释放鼠标按键
- **THEN** 列宽锁定在当前位置，不再变化

#### Scenario: 受最小宽度约束
- **WHEN** 用户尝试将列宽拖拽到小于 `ColumnSchema.minWidth`（默认 50px）
- **THEN** 系统阻止列宽继续缩小，停留在最小宽度

#### Scenario: 受最大宽度约束
- **WHEN** 用户尝试将列宽拖拽到大于 `ColumnSchema.maxWidth`（默认 500px）
- **THEN** 系统阻止列宽继续扩大，停留在最大宽度

#### Scenario: 拖拽中视觉反馈
- **WHEN** 用户正在拖拽 resize handle
- **THEN** resize handle 显示为蓝色高亮竖线，指示调整正在进行
