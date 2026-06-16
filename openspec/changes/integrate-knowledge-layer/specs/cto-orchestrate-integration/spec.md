# cto-orchestrate-integration

> 将 knowledge/INDEX.md 加载步骤集成到 cto-orchestrate 的 Bug 流程和功能流程中。

## ADDED Requirements

### Requirement: Bug flow loads knowledge index before root cause investigation

After 阶段〇 (task type determination) completes and before 阶段一 (root cause investigation) begins, the CTO agent SHALL load `knowledge/INDEX.md`, match Bug keywords against the domain quick-reference table, and read the full context of the matched domain entry.

#### Scenario: Bug with clear domain keywords

- **WHEN** Bug involves "行情延迟" or "K线数据缺失"
- **THEN** the domain quick-reference table matches "行情数据 (Market Data)" domain, and the CTO reads the full domain context before starting systematic-debugging

#### Scenario: Bug with no matching domain keywords

- **WHEN** Bug keywords do not match any domain in the quick-reference table
- **THEN** the CTO proceeds to 阶段一 without domain context, treating the Bug as potentially cross-domain

### Requirement: Feature flow queries knowledge index after code impact analysis

During 阶段二 (code impact analysis), after `codegraph_impact <symbol>` completes, the CTO agent SHALL query `knowledge/INDEX.md` to confirm known constraints and pitfalls in the affected domains.

#### Scenario: Feature change affects a single domain

- **WHEN** `codegraph_impact` shows changes limited to `src/data-storage/sync-engine/`
- **THEN** the CTO reads the "数据管道 (Data Pipeline)" domain entry to review known constraints before proceeding

#### Scenario: Feature change affects multiple domains

- **WHEN** `codegraph_impact` shows changes spanning `src/market-interface/` and `src/strategy-signal/`
- **THEN** the CTO reads both "行情数据" and "策略信号" domain entries

### Requirement: AGENTS.md session startup loads knowledge index

During session startup, after loading `.opencode/experiences/INDEX.md` (step 4), the CTO agent SHALL load `knowledge/INDEX.md` (step 5) to obtain global domain context.

#### Scenario: New session startup

- **WHEN** a new session begins
- **THEN** after steps 1-4 (claude-mem searches + experiences INDEX.md), the CTO loads `knowledge/INDEX.md` and notes the 5 domain entries and quick-reference table for the session
