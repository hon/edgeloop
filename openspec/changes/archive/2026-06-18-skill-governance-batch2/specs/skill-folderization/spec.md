# skill-folderization

## ADDED Requirements

### Requirement: Standard directory structure for pilot Skills

The `code-reviewer` and `arch-guardian` Skill directories SHALL adopt the standard directory structure defined in skill-governance.md §3.1.

#### Scenario: references/ directory created with content
- **WHEN** a pilot Skill is folderized
- **THEN** its directory SHALL contain `references/` with at least one `.md` file containing extracted detailed content
- **THEN** AND the SKILL.md SHALL include a list declaration of all files under `references/` and their purposes

### Requirement: SKILL.md slimmed to 80-150 lines

After folderization, each pilot Skill's SKILL.md SHALL be between 80-150 lines, containing only core flow instructions, Gotchas, and references declarations.

#### Scenario: code-reviewer slimmed
- **WHEN** detailed review checklists and project conventions are extracted to `references/`
- **THEN** code-reviewer/SKILL.md SHALL be ≤ 150 lines
- **THEN** AND SKILL.md SHALL retain: overview, trigger timing, review flow skeleton, integration method, Gotchas section, references file list

#### Scenario: arch-guardian slimmed
- **WHEN** boundary rules and doc-sync rules are extracted to `references/`
- **THEN** arch-guardian/SKILL.md SHALL be ≤ 150 lines
- **THEN** AND SKILL.md SHALL retain: configuration reading, scan scope, 4-layer scan skeleton, report format, rule maintenance, Gotchas section, references file list

### Requirement: Progressive disclosure via references/

The SKILL.md SHALL guide the model to read `references/` files when needed, using explicit references like "详见 references/<file>.md".

#### Scenario: Model follows reference to detailed rules
- **WHEN** the model loaded the slimmed SKILL.md and encounters "详见 references/boundary-rules.md"
- **THEN** the model SHALL be able to read `references/boundary-rules.md` for the full rule definitions
