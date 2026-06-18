# knowledge-curator Delta

## ADDED Requirements

### Requirement: Evolution 触发式检查 — Topic 聚合

The knowledge-curator lightweight mode SHALL scan all lesson frontmatters and aggregate lessons by `topic` field. When two or more lessons share the same topic AND at least one downstream consumer exists (a Skill references the topic via `related_skills`), the system SHALL flag the topic as `EVOLUTION_READY` for pattern creation.

#### Scenario: Two lessons share topic with consumer
- **WHEN** lessons 001 and 002 both have `topic: "proxy-connection"`
- **AND** at least one lesson's `related_skills` field is non-empty (e.g., `["error-handling-guide"]`)
- **THEN** the system SHALL output `EVOLUTION_READY: proxy-connection → pattern candidate (2 lessons, consumer: error-handling-guide)`

#### Scenario: Two lessons share topic without consumer
- **WHEN** lessons 008 and 013 both have `topic: "build-tooling"`
- **AND** both have `related_skills: []` (no downstream consumers)
- **THEN** the system SHALL record "topic build-tooling has 2 lessons but no downstream consumer — waiting for consumer"

#### Scenario: Single lesson for a topic
- **WHEN** only one lesson has `topic: "react-testing"`
- **THEN** the system SHALL NOT flag it as EVOLUTION_READY

### Requirement: Evolution 触发式检查 — Gotcha 推送

The knowledge-curator SHALL read each lesson's `gotcha` and `related_skills` fields, and SHALL push the `gotcha` text into the `## Gotchas` section of each referenced Skill's SKILL.md.

#### Scenario: Push gotcha to Skill with placeholder
- **WHEN** lesson-001 has `related_skills: ["error-handling-guide"]` and `gotcha: "Node.js 原生 fetch() 忽略 HTTPS_PROXY..."`
- **AND** `error-handling-guide/SKILL.md` has a placeholder Gotchas comment (`<!-- 暂无 Gotchas...`)
- **THEN** the system SHALL replace the placeholder with the actual gotcha text in bullet format: `- Node.js 原生 fetch() 忽略 HTTPS_PROXY 环境变量，需手动实现 HTTP CONNECT 隧道代理（from lesson-001）`

#### Scenario: Push gotcha to Skill with existing content
- **WHEN** a lesson's gotcha is being pushed to a Skill that already has Gotchas content
- **AND** the gotcha text is not already present (similarity < 80%)
- **THEN** the system SHALL append the new gotcha bullet to the existing list

#### Scenario: Skip duplicate gotcha
- **WHEN** a lesson's gotcha text is >80% similar to an existing gotcha in the Skill
- **THEN** the system SHALL skip the push and record "gotcha already present"

### Requirement: Stale 检测

The knowledge-curator SHALL check all active Skills' `updated` frontmatter field and emit a WARN if the skill has not been updated in over 90 days.

#### Scenario: Stale skill detected
- **WHEN** a Skill has `status: active` and `updated` is more than 90 days ago
- **AND** the Skill is not a Subagent Skill or command-mapped Skill
- **THEN** the system SHALL output `WARN: stale-skill <name> — last updated <N> days ago`

#### Scenario: Subagent Skill exempt from stale
- **WHEN** a Skill is loaded by a subagent (arch-guardian, code-reviewer, security-scanner, test-quality, knowledge-curator)
- **THEN** the system SHALL NOT emit stale WARN regardless of `updated` date

### Requirement: Gotchas 等效段统一重命名

The knowledge-curator SHALL rename all non-standard Gotchas section headers to the standard `## Gotchas` format.

#### Scenario: Rename equivalent section
- **WHEN** a Skill has `## 常见陷阱（Red Flags）` or `## 常见遗漏（Red Flags）` as a section header
- **THEN** the system SHALL rename it to `## Gotchas` while preserving all content under the section

## MODIFIED Requirements

### Requirement: 工作流步骤重编号

The knowledge-curator workflow steps SHALL be renumbered to accommodate the new Evolution check step.

#### Scenario: Step numbering after insertion
- **WHEN** Evolution check is added as step 4
- **THEN** the workflow SHALL be: 步骤 1 (README 同步) → 步骤 2 (架构总览同步) → 步骤 3 (知识层维护) → 步骤 4 (Evolution 触发式检查) → 步骤 5 (经验捕获) → 步骤 6 (输出结构化报告)
