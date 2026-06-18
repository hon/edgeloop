# cto-orchestrate Delta

## MODIFIED Requirements

### Requirement: Bug/功能流程中 docs-curator 调用替换为 knowledge-curator

The `cto-orchestrate` SKILL.md SHALL invoke `knowledge-curator` subagent (not `docs-curator`) in both Bug fix and feature development workflows.

#### Scenario: Bug 流程经验捕获调用更新
- **WHEN** a Bug fix completes and reaches the experience capture step
- **THEN** the workflow SHALL call `subagent: knowledge-curator` (not `subagent: docs-curator`)
- **THEN** AND the prompt SHALL reference `knowledge-curator`

#### Scenario: 功能流程文档同步调用更新
- **WHEN** a feature development reaches the docs sync step (after code review)
- **THEN** the workflow SHALL call `subagent: knowledge-curator` (not `subagent: docs-curator`)
- **THEN** AND the prompt SHALL reference `knowledge-curator`

#### Scenario: 完工报告中的 Docs Curator 段更新
- **WHEN** the completion report is generated
- **THEN** the checklist item SHALL be labeled "Knowledge Curator" (not "Docs Curator")
- **THEN** AND the description SHALL reference `knowledge-curator` subagent
