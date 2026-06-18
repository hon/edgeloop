## MODIFIED Requirements

### Requirement: Light Mode Workflow Steps

knowledge-curator 轻型模式 SHALL 在 Evolution 触发式检查和经验捕获之间新增步骤 5「Skill 质量审查」，后续步骤重新编号。

#### Scenario: New step ordering
- **WHEN** knowledge-curator 轻型模式运行
- **THEN** 步骤顺序 SHALL 为：1. README 同步 → 2. 架构总览同步 → 3. 知识层维护 → 4. Evolution 触发式检查 → 5. Skill 质量审查 → 6. 经验捕获 → 7. 输出结构化报告

#### Scenario: Skill quality review triggers on modified skills
- **WHEN** 步骤 5 运行且 `modifiedFiles` 包含 `.opencode/skills/**/SKILL.md`
- **THEN** 系统 SHALL 通过 Task 工具加载 `skill-reviewer` skill，传入从 modifiedFiles 提取的 Skill 名称列表

#### Scenario: Skill quality review skipped when no skills modified
- **WHEN** 步骤 5 运行且 `modifiedFiles` 不包含任何 `.opencode/skills/` 文件
- **THEN** 系统 SHALL 跳过步骤 5，记录「无需审查」

#### Scenario: Report summary includes quality review
- **WHEN** 步骤 7 输出结构化报告
- **THEN** 概要表 SHALL 新增「Skill 质量审查」行，详情段追加审查结果

### Requirement: Stale Detection Exemption List

Stale 检测的 Subagent Skill 豁免列表 SHALL 包含 `skill-reviewer`。

#### Scenario: skill-reviewer excluded from stale detection
- **WHEN** 步骤 4c Stale 检测运行
- **THEN** `skill-reviewer` SHALL 被列入 Subagent Skill 豁免列表，不参与 stale 判定
