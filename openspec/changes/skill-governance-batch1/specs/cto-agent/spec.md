# cto-agent Delta

## MODIFIED Requirements

### Requirement: Subagent 注册表 docs-curator → knowledge-curator

The CTO agent configuration (`.opencode/agent/cto.md`) SHALL register `knowledge-curator` instead of `docs-curator` as an available subagent.

#### Scenario: Subagent 编排描述更新
- **WHEN** the rename is complete
- **THEN** the "核心职责" section SHALL list `knowledge-curator` (not `docs-curator`) among the subagent orchestration targets

#### Scenario: Subagent 表格更新
- **WHEN** the rename is complete
- **THEN** the "可用 Subagent" table SHALL contain a row for `knowledge-curator` with appropriate trigger timing and responsibilities

#### Scenario: 技能列表更新
- **WHEN** the rename is complete
- **THEN** the "技能" section SHALL list `knowledge-curator` (not `docs-curator`) if applicable
