# docs-curator-agent

> 文档维护 subagent — 在代码变更实施完成后、归档前，自动同步项目文档与知识层。

## ADDED Requirements

### Requirement: Agent invocation by CTO

CTO agent SHALL invoke docs-curator as a subagent after code-reviewer passes and before /opsx-archive runs.
docs-curator SHALL receive the change name, modified file list, and code-reviewer report as input.

#### Scenario: Normal invocation after code review

- **WHEN** code-reviewer completes with no blocking issues
- **THEN** CTO invokes docs-curator subagent with the change context

#### Scenario: Code review blocking

- **WHEN** code-reviewer returns Critical issues requiring code changes
- **THEN** docs-curator SHALL NOT be invoked until the issues are resolved and code-reviewer re-runs

### Requirement: README synchronization

docs-curator SHALL inspect all packages modified by the change and verify their README.md files contain the four required elements: one-sentence description, quick-start example, API overview, and related document links. If any element is missing, docs-curator SHALL update the README.md.

#### Scenario: New export added to package

- **WHEN** a change adds a new exported function to `src/data-storage/sync-engine/`
- **THEN** docs-curator updates `src/data-storage/sync-engine/README.md` API overview to include the new export

#### Scenario: README already complete

- **WHEN** all affected package README.md files already contain all four required elements
- **THEN** docs-curator reports "无需变更" for README sync

### Requirement: Architecture overview synchronization

docs-curator SHALL check if the change qualifies as an architecture-level change (new data source, changed layer responsibilities, new cross-language pattern, new infrastructure). If so, docs-curator SHALL update `openspec/specs/global/architecture-overview.md` accordingly.

#### Scenario: Architecture-level change detected

- **WHEN** a change introduces a new data source adapter with a new cross-language pattern
- **THEN** docs-curator updates architecture-overview.md §§2-3 to reflect the new capabilities

#### Scenario: Non-architecture change

- **WHEN** a change is a minor feature addition within an existing module
- **THEN** docs-curator reports "无需变更" for architecture overview

### Requirement: Knowledge layer maintenance

docs-curator SHALL check the knowledge layer against the maintenance rules defined in `knowledge-layer.md` §8.4 and update the following files as needed:

- `knowledge/bugs/pattern-index.md` — if the change fixes a reproducible bug pattern
- `knowledge/lessons/lesson-index.md` — if the change produces reusable experience
- `knowledge/meta/change-index.md` — if the change meets the inclusion criteria (§5.3)
- `knowledge/INDEX.md` and `knowledge/domains/` — if a spec is added/deprecated or a new domain is introduced

#### Scenario: Architecture-level change archived

- **WHEN** an architecture-level change (e.g., new data pipeline pattern) is being archived
- **THEN** docs-curator appends an entry to `knowledge/meta/change-index.md` under the relevant domain

#### Scenario: No knowledge layer updates needed

- **WHEN** none of the knowledge layer maintenance triggers are hit
- **THEN** docs-curator reports "无需变更" for knowledge layer maintenance

### Requirement: Experience capture

docs-curator SHALL review the development process and determine whether any experiences are worth recording. If so, docs-curator SHALL write them to `.opencode/experiences/` or `knowledge/lessons/lesson-index.md` based on the capture rules.

#### Scenario: Non-obvious root cause discovered

- **WHEN** a bug fix reveals a non-obvious root cause (API behavior mismatch, environment difference, third-party library quirk)
- **THEN** docs-curator captures the experience with context, problem, root cause, and solution

#### Scenario: Trivial fix

- **WHEN** a bug fix is a simple typo or configuration correction
- **THEN** docs-curator reports "无需记录" for experience capture

### Requirement: Structured report output

docs-curator SHALL output a structured report that CTO can embed directly into the completion checklist. The report SHALL include:

- A summary line for the checklist row (e.g., "已更新 README x1 + knowledge/meta/change-index.md")
- A detailed section listing each file updated with a one-line description of the change
- A section listing items checked but requiring no change

#### Scenario: Multiple updates made

- **WHEN** docs-curator updates README.md for 2 packages and adds a bug pattern entry
- **THEN** the report summary reads "已更新 README x2 + bugs/pattern-index.md" and the detail section lists each file with a description
