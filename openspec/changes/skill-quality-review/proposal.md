## Why

`skill-governance.md` 已定义 Skill 全生命周期的治理规则，但聚焦于**知识资产健康度**（stale 检测、Gotcha 新鲜度、生命周期推进），不涵盖 **Skill 内容质量**。实际扫描发现 12 处质量缺陷正在发生：编号混乱（3 处）、逻辑重复（6 处）、跨 Skill 矛盾/流程缺口（3 处）。最严重的是跨 Skill 合约破裂——Skill A 依赖 B 的承诺，但 B 从未被调用。需要建立一套系统化的 Skill 内容质量审查机制来防止知识体系熵增。

## What Changes

- 创建 `skill-quality-guide.md` — §A 7 条可自动化规则 + §B 4 条审查原则，作为 Skill 内容质量审查标准
- 创建 `skill-reviewer` skill — 审查执行者，加载 guide 对 SKILL.md 逐项审查
- 修改 `knowledge-curator` — 轻型模式新增步骤 5「Skill 质量审查」，步骤重新编号
- 修改 `capability-bootstrap` — 创建 Skill 时内建三处合规自查（模板、创建前 5 条自查、可选深度审查）
- 修改 `skill-governance.md` — 治理矩阵新增 Skill 质量行、流程图插入步骤 5、报告结构新增 SKILL_QUALITY 段

## Capabilities

### New Capabilities

- `skill-quality-review`: Skill 内容质量审查机制。包括原则指南（§A 机械规则 + §B 审查原则）、skill-reviewer 审查执行者、knowledge-curator 集成点、capability-bootstrap 合规改造

### Modified Capabilities

- `knowledge-curator`: 轻型模式新增步骤 5「Skill 质量审查」— 当变更涉及 `.opencode/skills/` 文件时，加载 skill-reviewer 执行审查；步骤 5/6 重新编号为 6/7
- `capability-bootstrap`: 步骤 3b 模板补全六字段 frontmatter + Gotchas 占位；步骤 4 追加 5 条创建前自查；步骤 5 追加可选深度审查
- `skill-governance`: §10.1 治理矩阵新增 Skill 质量行；§8.2 轻型模式流程图插入步骤 5；§9.1 报告结构新增 SKILL_QUALITY 段

## Impact

- 仅影响 `.opencode/skills/` 和 `openspec/specs/global/` 下的 Markdown 文件
- 不涉及 `src/` TypeScript 代码、API、或外部依赖
- 与现有治理体系互补：knowledge-curator 守护知识资产健康，skill-reviewer 守护内容质量
