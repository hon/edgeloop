## MODIFIED Requirements

### Requirement: SKILL.md Template

步骤 3b 生成 SKILL.md 时的模板 SHALL 包含完整的六字段 frontmatter 和 Gotchas 段。

#### Scenario: Template includes all governance fields
- **WHEN** capability-bootstrap 生成 SKILL.md 模板
- **THEN** 模板 frontmatter SHALL 包含 `name`、`description`（触发句式）、`category`、`status: draft`、`created`、`updated` 六个必填字段

#### Scenario: Template includes Gotchas placeholder
- **WHEN** capability-bootstrap 生成 SKILL.md 模板
- **THEN** 模板 SHALL 包含 `## Gotchas` 段，初建时可占位 `<!-- TODO: 在实际使用中积累 Gotchas -->`

#### Scenario: Format requirements updated
- **WHEN** capability-bootstrap 展示格式要求
- **THEN** 格式要求 SHALL 说明 frontmatter 六字段、Gotchas 段必含、references/ 声明要求

### Requirement: Pre-Creation Self-Check

步骤 4「确认生成内容」SHALL 追加 5 条创建前自查清单。

#### Scenario: Self-check items displayed
- **WHEN** capability-bootstrap 执行步骤 4
- **THEN** 系统 SHALL 展示 5 条自查项：编号连续性、引用存在性、段落重复、通用知识教学、行数区间

#### Scenario: Self-check is advisory only
- **WHEN** 创建者查看自查清单
- **THEN** 自查 SHALL 不设 FAIL/阻断概念，不可判定的项标记为「待 skill-reviewer 审查」

### Requirement: Optional Deep Review

步骤 5「走 OpenSpec 流程」SHALL 提供可选深度质量审查入口。

#### Scenario: Deep review available
- **WHEN** capability-bootstrap 执行步骤 5
- **THEN** 系统 SHALL 提示可选的深度审查——加载 skill-reviewer skill 执行完整 A1~A7 + B1~B4 审查

#### Scenario: Deep review is optional
- **WHEN** 创建者看到深度审查提示
- **THEN** 创建者 SHALL 可以选择跳过，直接进入 OpenSpec 流程
