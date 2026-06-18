## MODIFIED Requirements

### Requirement: Governance Matrix Includes Skill Quality

§10.1 五层治理矩阵 SHALL 扩展为六层，新增 Skill 质量维度。

#### Scenario: New row added to matrix
- **WHEN** skill-governance.md §10.1 被读取
- **THEN** 治理矩阵 SHALL 包含一行：「Skill 质量 | skill-reviewer (skill) | 编号连续性、内部一致性、跨 Skill 合约、Anthropic 合规 | 轻型每次变更 + 全量周期性」

### Requirement: Light Mode Flow Includes Step 5

§8.2 轻型模式流程图 SHALL 反映步骤 5「Skill 质量审查」的插入。

#### Scenario: Flow diagram updated
- **WHEN** skill-governance.md §8.2 被读取
- **THEN** 流程图 SHALL 在步骤 4「Evolution 触发式检查」和步骤 5「输出轻型报告」之间插入步骤 5「Skill 质量审查」，原步骤 5 重新编号为步骤 6

### Requirement: Report Structure Includes SKILL_QUALITY Section

§9.1 报告结构 SHALL 新增 SKILL_QUALITY 段。

#### Scenario: New section in governance report
- **WHEN** knowledge-curator 全量模式输出 governance 报告
- **THEN** 报告 SHALL 在 STATS 段之后包含 `SKILL_QUALITY` 段，列出 CRITICAL（编号跳号/引用死链/合约破裂）和 WARN（内部重复/矛盾/合规/信息密度）统计
