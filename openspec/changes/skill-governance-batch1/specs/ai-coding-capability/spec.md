# ai-coding-capability Delta

## MODIFIED Requirements

### Requirement: Agent 清单中 knowledge-curator 条目与实际文件系统一致

The `ai-coding-capability.md` §2.1 Agent table SHALL reflect the actual file names and paths on disk for the knowledge-curator agent.

#### Scenario: Agent 条目文件名修正
- **WHEN** docs-curator agent file is renamed to knowledge-curator
- **THEN** the §2.1 Agent table row for Knowledge Curator SHALL reference `.opencode/agent/knowledge-curator.md` (not `docs-curator.md`)
- **THEN** AND the status SHALL reflect actual implementation state (not claimed "completed" before the rename occurred)

### Requirement: Skill 清单中 knowledge-curator 条目与实际文件系统一致

The `ai-coding-capability.md` §2.2 Skill table SHALL reflect the actual skill directory and file names for knowledge-curator.

#### Scenario: Skill 条目目录名修正
- **WHEN** docs-curator skill directory is renamed to knowledge-curator
- **THEN** the §2.2 Skill table row for knowledge-curator SHALL reference `skills/knowledge-curator/SKILL.md` (not `skills/docs-curator/SKILL.md`)
- **THEN** AND the description SHALL include "轻型治理扫描" to reflect expanded responsibilities

### Requirement: 拓扑图 docs-curator 引用更新

The `ai-coding-capability.md` §2.5 integration topology diagram SHALL replace all `docs-curator` references with `knowledge-curator`.

#### Scenario: 拓扑图引用更新
- **WHEN** the rename is complete
- **THEN** §2.5 topology diagram SHALL show `knowledge-curator` (not `docs-curator`)
- **THEN** AND §5.1/§5.2 integration point descriptions SHALL reference `knowledge-curator`
