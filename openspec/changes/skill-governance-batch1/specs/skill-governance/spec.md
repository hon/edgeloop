# skill-governance Delta

## MODIFIED Requirements

### Requirement: §1.1 当前状态描述更新

The `skill-governance.md` document §1.1 SHALL reflect that the first batch of governance foundation has been implemented.

#### Scenario: §1.1 状态文字更新
- **WHEN** the governance batch 1 implementation is complete
- **THEN** `skill-governance.md` §1.1 SHALL replace "`knowledge-curator` 的轻型模式和全量模式尚在开发中，当前由 `docs-curator` 提供部分能力（文档同步 + 知识层维护 + 经验捕获）" with "`knowledge-curator` agent 已创建（原 `docs-curator` 改名并扩展职责），轻型模式和全量模式尚在开发中，当前提供文档同步 + 知识层维护 + 经验捕获能力"
- **THEN** AND §1.1 SHALL update "Lesson frontmatter 新字段（`topic`/`gotcha`/`related_skills`）尚未迁移" to "Lesson frontmatter 已按新字段（`topic`/`gotcha`/`related_skills`）完成迁移（2026-06-18）"

## ADDED Requirements

### Requirement: Skill frontmatter 标准化

All 13 Skill SKILL.md files SHALL include the governance-required frontmatter fields: `name`, `description` (in "当 XX 时使用" format), `category`, `status`, `created`, `updated`.

#### Scenario: Skill frontmatter 字段完整性
- **WHEN** any Skill SKILL.md is loaded
- **THEN** its frontmatter SHALL contain all six fields (`name`, `description`, `category`, `status`, `created`, `updated`)
- **THEN** AND `description` SHALL use the "当 XX 时使用" trigger-based format (or "Use when..." for English Skills)
- **THEN** AND `category` SHALL be one of the 7 classification labels from skill-governance.md §2.1

### Requirement: Gotchas 段存在性

All Skill SKILL.md files SHALL contain a `## Gotchas` section.

#### Scenario: Gotchas 段占位
- **WHEN** a Skill has no associated lessons with `gotcha` fields
- **THEN** its `## Gotchas` section SHALL contain the placeholder comment: `<!-- 暂无 Gotchas，knowledge-curator 将在相关 lesson 产生后自动填充 -->`

### Requirement: Lesson frontmatter 升级

All 13 Lesson files SHALL migrate from old field format (`tags`, `related` as file paths, `date`, `importance`, `domain` as Chinese labels) to new field format (`topic`, `gotcha`, `related_skills`, `domain` as kebab-case, `created`, `updated`, `lesson_number`).

#### Scenario: Lesson frontmatter 字段迁移
- **WHEN** a Lesson file is loaded
- **THEN** its frontmatter SHALL contain `topic` (single kebab-case string, derived from primary topic)
- **THEN** AND SHALL contain `gotcha` (1-3 sentence trap warning extracted from conclusion section)
- **THEN** AND SHALL contain `related_skills` (array of Skill names)
- **THEN** AND SHALL contain `domain` as English kebab-case (e.g., `market-data`, `strategy-signal`)
- **THEN** AND SHALL contain `lesson_number` (integer from filename)
- **THEN** AND SHALL contain `created` and `updated` dates
- **THEN** AND the old fields `tags`, `related` (path format), `importance`, `date` SHALL be removed
