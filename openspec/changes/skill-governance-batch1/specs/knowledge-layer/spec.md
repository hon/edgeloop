# knowledge-layer Delta

## MODIFIED Requirements

### Requirement: 维护责任归属从 docs-curator 迁移到 knowledge-curator

The `knowledge-layer.md` §8.4 and §9 SHALL replace all references to `docs-curator` with `knowledge-curator` after the rename.

#### Scenario: 维护表格引用更新
- **WHEN** docs-curator agent is renamed to knowledge-curator
- **THEN** §8.4 maintenance responsibility table SHALL reference `knowledge-curator` (not `docs-curator`)
- **THEN** AND §9 all occurrences of `docs-curator` SHALL be replaced with `knowledge-curator`

#### Scenario: 原则段落引用更新
- **WHEN** the rename is complete
- **THEN** the principle paragraph in §9 SHALL reference `knowledge-curator agent` (not `docs-curator agent`)
- **THEN** AND all maintenance operation descriptions SHALL reference `knowledge-curator` (not `docs-curator`)
