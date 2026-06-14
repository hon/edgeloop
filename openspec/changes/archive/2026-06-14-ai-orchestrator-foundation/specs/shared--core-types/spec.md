## ADDED Requirements

### Requirement: ToolDefinition 接口

系统 SHALL 在 `shared/core-types/` 中定义 `ToolDefinition` 接口和 `JSONSchema` 类型，作为所有层工具调用的统一契约。无论调用者是硬编码路由（Phase 2）还是 LLM（Phase 4），使用同一套接口定义。

#### Scenario: ToolDefinition 包含完整字段
- **WHEN** 使用 `ToolDefinition` 类型
- **THEN** 包含 `name`（工具名）、`description`（自然语言描述）、`schema`（JSON Schema）、`requiredRole`（权限角色）、`requiresConfirmation`（确认标识）

#### Scenario: JSONSchema 类型包含精度和边界条件
- **WHEN** 使用 `JSONSchema` 类型
- **THEN** 包含 `type`、`properties`（每个属性含 `type`、`description`、`minimum`、`maximum`、`enum`）、`required`

#### Scenario: requiredRole 使用联合类型
- **WHEN** 设置 `requiredRole`
- **THEN** 仅允许 `'user' | 'analyst' | 'trader' | 'admin'` 四个值

### Requirement: 包导出

`@hon/trading-agents-types` SHALL 从入口导出 `ToolDefinition` 和 `JSONSchema`。

#### Scenario: 导出新类型
- **WHEN** `import { ToolDefinition, JSONSchema } from '@hon/trading-agents-types'`
- **THEN** 类型可正常使用
