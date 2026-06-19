## ADDED Requirements

### Requirement: Skill Quality Review Guide

系统 SHALL 提供 `skill-quality-guide.md` 作为 Skill 内容质量的审查标准，包含 §A 可自动化规则和 §B 审查原则。

#### Scenario: Guide exists with all required sections
- **WHEN** 系统初始化完成后
- **THEN** `openspec/specs/global/skill-quality-guide.md` 文件存在且包含 §A 章节（A1~A7 共 7 条规则）和 §B 章节（B1~B4 共 4 条原则）

#### Scenario: §A rules are machine-checkable
- **WHEN** skill-reviewer 执行 §A 审查
- **THEN** A1~A7 每条规则均可通过正则/结构化解析判断 PASS/FAIL，无需 AI 语义理解

#### Scenario: §B principles require judgment
- **WHEN** skill-reviewer 执行 §B 审查
- **THEN** B1~B4 每条原则需要 AI 对 Skill 内容的语义理解，无法通过简单模式匹配判定

### Requirement: Skill Reviewer Skill

系统 SHALL 提供 `skill-reviewer` skill 作为审查执行者，加载 `skill-quality-guide.md` 作为审查标准，对指定的 SKILL.md 文件逐项审查。

#### Scenario: Review single skill on demand
- **WHEN** skill-reviewer 被调用且传入 `targetSkills: <name>`
- **THEN** 系统审查 `.opencode/skills/<name>/SKILL.md`，按 A1~A7 逐条检查并输出 PASS/FAIL，按 B1~B4 逐条判断并输出审查意见

#### Scenario: Review all skills in batch
- **WHEN** skill-reviewer 被调用且传入 `targetSkills: "all"`
- **THEN** 系统扫描 `.opencode/skills/*/SKILL.md` 全部文件并逐 Skill 审查

#### Scenario: Review skills from modified files
- **WHEN** skill-reviewer 被调用且传入从 `modifiedFiles` 推断的 Skill 名称列表
- **THEN** 系统仅审查列表中的 Skill，去重后逐 Skill 执行审查

#### Scenario: Output structured report
- **WHEN** skill-reviewer 完成审查
- **THEN** 输出结构化报告，包含 CRITICAL 项表格、WARN 项表格和统计概要（审查数/通过数/CRITICAL 数/WARN 数）

#### Scenario: Critical items escalate
- **WHEN** 审查发现 A1（编号混乱）、A3（Frontmatter 缺失）、A5（引用死链）、B2（跨 Skill 合约破裂）
- **THEN** 该类问题标记为 CRITICAL 级别

#### Scenario: Self-compliance
- **WHEN** skill-reviewer 的 SKILL.md 被创建
- **THEN** 其自身 SHALL 满足 A1~A7 全部 §A 规则，包括 frontmatter 六字段、description 触发句式、Gotchas 段存在、references/ 声明完整

### Requirement: Knowledge Curator Integration

knowledge-curator 轻型模式 SHALL 在变更涉及 Skill 文件时，自动触发 Skill 质量审查。

#### Scenario: Trigger quality review when skills modified
- **WHEN** knowledge-curator 轻型模式运行的 `modifiedFiles` 包含 `.opencode/skills/**/SKILL.md`
- **THEN** 执行步骤 5「Skill 质量审查」，加载 skill-reviewer skill 审查受影响的 Skill

#### Scenario: Skip quality review when no skills modified
- **WHEN** knowledge-curator 轻型模式运行的 `modifiedFiles` 不包含任何 `.opencode/skills/` 文件
- **THEN** 跳过步骤 5，记录「本次变更不涉及 Skill 文件，跳过质量审查」

#### Scenario: Report integration
- **WHEN** skill-reviewer 返回审查报告
- **THEN** CRITICAL 项纳入知识维护报告的 CRITICAL 段落，WARN 项纳入 WARN 段落，概要表新增「Skill 质量审查」行

#### Scenario: Step renumbering
- **WHEN** knowledge-curator SKILL.md 新增步骤 5
- **THEN** 原步骤 5「经验捕获」SHALL 重新编号为步骤 6，原步骤 6「输出结构化报告」SHALL 重新编号为步骤 7，所有文中引用同步更新

### Requirement: Capability Bootstrap Compliance

capability-bootstrap skill SHALL 在创建 Skill 时内置质量合规自查。

#### Scenario: Template includes full frontmatter
- **WHEN** capability-bootstrap 步骤 3b 生成 SKILL.md 模板
- **THEN** 模板 SHALL 包含 `name`、`description`（触发句式）、`category`、`status: draft`、`created`、`updated` 六个 frontmatter 字段，以及 `## Gotchas` 占位段

#### Scenario: Pre-creation self-check
- **WHEN** capability-bootstrap 步骤 4 确认生成内容
- **THEN** 系统 SHALL 展示 5 条自查项：编号连续性、引用存在性、段落重复、通用知识教学、行数区间

#### Scenario: Optional deep review
- **WHEN** capability-bootstrap 步骤 5 走 OpenSpec 流程
- **THEN** 系统 SHALL 提供可选的深度质量审查选项——加载 skill-reviewer skill 执行完整 A1~A7 + B1~B4 审查

### Requirement: Skill Governance Matrix Update

skill-governance.md SHALL 反映 Skill 质量审查维度的新增。

#### Scenario: Governance matrix row
- **WHEN** skill-governance.md 被更新
- **THEN** §10.1 治理矩阵 SHALL 新增一行：「Skill 质量 | skill-reviewer (skill) | 编号连续性、内部一致性、跨 Skill 合约、Anthropic 合规 | 轻型每次变更 + 全量周期性」

#### Scenario: Light mode flow diagram
- **WHEN** skill-governance.md 被更新
- **THEN** §8.2 轻型模式流程图 SHALL 在步骤 4 和步骤 5 之间插入步骤 5「Skill 质量审查」，原步骤 5 重新编号为步骤 6

#### Scenario: Report structure section
- **WHEN** skill-governance.md 被更新
- **THEN** §9.1 报告结构 SHALL 在 STATS 段之后新增 `SKILL_QUALITY` 段，包含 CRITICAL 和 WARN 统计
