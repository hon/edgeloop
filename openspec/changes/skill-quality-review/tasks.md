## 1. 创建审查标准

- [x] 1.1 创建 `openspec/specs/global/skill-quality-guide.md`，包含 §A 7 条可自动化规则（A1~A7）和 §B 4 条审查原则（B1~B4）
- [x] 1.2 验证 guide 文件存在、行数 > 80、所有 A1~A7 和 B1~B4 章节齐全

## 2. 创建 skill-reviewer skill

- [x] 2.1 创建目录 `.opencode/skills/skill-reviewer/references/`
- [x] 2.2 创建 `.opencode/skills/skill-reviewer/SKILL.md`，包含 frontmatter 六字段、3 步工作流（确定范围 → §A 扫描 → §B 审查）、输出格式模板、关联文档链接、Gotchas 占位
- [x] 2.3 创建 `.opencode/skills/skill-reviewer/references/rule-checklist.md`，包含 A1~A7 逐项检查清单
- [x] 2.4 对 skill-reviewer 自身执行 A1~A7 自检，确认编号连续、标题层级正确、frontmatter 完整、引用存在、Gotchas 段存在、references/ 已声明

## 3. 修改 knowledge-curator — 新增步骤 5

- [x] 3.1 在步骤 4「Evolution 触发式检查」和步骤 5「经验捕获」之间插入新步骤 5「Skill 质量审查」
- [x] 3.2 原步骤 5「经验捕获」重新编号为步骤 6，原步骤 6「输出结构化报告」重新编号为步骤 7
- [x] 3.3 步骤 7 报告模板概要表新增「Skill 质量审查」行，文中引用「步骤 1-5」更新为「步骤 1-6」
- [x] 3.4 步骤 4c Stale 检测豁免列表添加 `skill-reviewer`
- [x] 3.5 验证步骤编号连续：`grep "^### 步骤"` 输出 1~7

## 4. 修改 capability-bootstrap — 三处注入

- [x] 4.1 步骤 3b 模板升级：frontmatter 从 2 字段扩展为 6 字段（name, description 触发句式, category, status: draft, created, updated），新增 `## Gotchas` 占位段
- [x] 4.2 步骤 3b 格式要求同步更新：说明 frontmatter 六字段、Gotchas 段必含、references/ 声明要求
- [x] 4.3 步骤 4 后追加 4-a「Skill 质量自查（创建前）」— 5 条自查清单（编号、引用、重复、通用知识、行数），标注「不是准入关卡」
- [x] 4.4 步骤 5 后追加 5-a「【可选】深度质量审查」— 加载 skill-reviewer 执行完整审查
- [x] 4.5 验证主步骤编号未被影响：`grep "^### 步骤"` 确认 0~6 连续

## 5. 同步更新 skill-governance.md

- [x] 5.1 §10.1 五层治理矩阵新增 Skill 质量行
- [x] 5.2 §8.2 轻型模式流程图在步骤 4 和步骤 5 之间插入步骤 5「Skill 质量审查」，原步骤 5→步骤 6
- [x] 5.3 §9.1 报告结构在 STATS 段之后新增 `SKILL_QUALITY` 段

## 6. 最终验证

- [x] 6.1 确认所有新建文件存在（guide + skill-reviewer SKILL.md + rule-checklist.md）
- [x] 6.2 确认所有引用链路正确（skill-reviewer → guide, knowledge-curator → skill-reviewer, capability-bootstrap → guide）
- [x] 6.3 验证 Anthropic 合规：新 SKILL.md 不含通用知识教学、不含僵化决策树
