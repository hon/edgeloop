

## Purpose

Checkbox UI 组件及其导出契约。

## Requirements

### Requirement: Checkbox 组件

shared-ui 提供一个 shadcn 风格的 Checkbox 组件，基于 @radix-ui/react-checkbox，用于替代原生 `<input type="checkbox">`。

- 组件位于 `src/shared/ui/src/components/ui/checkbox.tsx`
- 从 shadcn/ui 模板复制，保持一致的 API 风格
- 使用 cn() 组合 className，支持自定义 className
- 支持 checked/indeterminate 状态
- 支持 disabled 状态

#### Scenario: 渲染 Checkbox
- **WHEN** 渲染 `<Checkbox />`
- **THEN** 渲染一个可点击的复选框，包含选中指示器

#### Scenario: 选中状态
- **WHEN** 用户点击未选中的 Checkbox
- **THEN** Checkbox 变为选中状态，显示选中图标

#### Scenario: disabled 状态
- **WHEN** Checkbox 设置 disabled 属性
- **THEN** Checkbox 呈灰色，不可点击

### Requirement: Checkbox 导出

Checkbox 组件从 `@hon/edgeloop-shared-ui` 的 barrel 导出。

#### Scenario: 从 barrel 导入
- **WHEN** 使用 `import { Checkbox } from '@hon/edgeloop-shared-ui'`
- **THEN** 成功导入 Checkbox 组件，无 TypeScript 错误
