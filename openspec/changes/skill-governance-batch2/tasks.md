## 1. knowledge-curator 轻型模式 — 新增步骤 4（Evolution 检查 + Stale 检测）

- [x] 1.1 在 knowledge-curator SKILL.md 中，将原「步骤 4：经验捕获」重编号为「步骤 5」，原「步骤 5：输出结构化报告」重编号为「步骤 6」，在步骤 3 和原步骤 4 之间插入新「步骤 4：Evolution 触发式检查」
- [x] 1.2 编写步骤 4a（Topic 聚合）逻辑：遍历 `knowledge/lessons/lesson-*.md`，读取 frontmatter `topic` + `related_skills`，统计 topic 出现次数；≥ 2 且有消费者 → 标记 EVOLUTION_READY；≥ 2 无消费者 → 记录等待
- [x] 1.3 编写步骤 4b（Gotcha 推送）逻辑：遍历 lessons 的 `gotcha` + `related_skills`，对每个 Skill 读取 `## Gotchas` 段；占位注释 → 替换为实际内容；有内容 → 去重追加
- [x] 1.4 在步骤 4b 中增加等效段重命名：检测 `## 常见陷阱（Red Flags）` 或 `## 常见遗漏（Red Flags）` → 替换标题为 `## Gotchas`
- [x] 1.5 编写步骤 4c（Stale 检测）逻辑：扫描 Skills 的 `status` + `updated`，active + >90天 → WARN，豁免 Subagent/命令映射 Skill
- [x] 1.6 更新步骤 6（输出结构化报告），在概要表中新增 Evolution 和 Stale 检查结果行

## 2. code-reviewer 文件夹化

- [x] 2.1 创建 `.opencode/skills/code-reviewer/references/review-checklist.md`，从 SKILL.md 提取 7 维审查的逐项检查清单（TSDoc/类型安全/错误处理/性能/风格）
- [x] 2.2 创建 `.opencode/skills/code-reviewer/references/project-conventions.md`，提取项目专属约定（时间戳/交易对/K线周期格式检查）
- [x] 2.3 创建 `.opencode/skills/code-reviewer/references/common-miss-patterns.md`，提取「常见遗漏」和「常见漏报与对策」段
- [x] 2.4 瘦身 code-reviewer SKILL.md 至 ≤150 行：删除已提取的详细内容，替换为 `references/` 引用（"详见 references/<file>.md"），新增 references 文件清单声明

## 3. arch-guardian 文件夹化

- [x] 3.1 创建 `.opencode/skills/arch-guardian/references/boundary-rules.md`，提取 13 条边界规则详细定义
- [x] 3.2 创建 `.opencode/skills/arch-guardian/references/doc-sync-rules.md`，提取 6 条文档同步规则
- [x] 3.3 瘦身 arch-guardian SKILL.md 至 ≤150 行：删除已提取的详细规则，替换为 `references/` 引用，新增 references 文件清单声明

## 4. Gotchas 等效段重命名

- [x] 4.1 重命名 `capability-bootstrap/SKILL.md`：`## 常见陷阱（Red Flags）` → `## Gotchas`
- [x] 4.2 重命名 `code-reviewer/SKILL.md`：`## 常见遗漏（Red Flags）` → `## Gotchas`
- [x] 4.3 重命名 `cto-orchestrate/SKILL.md`：`## 常见陷阱（Red Flags）` → `## Gotchas`
- [x] 4.4 重命名 `security-scanner/SKILL.md`：`## 常见遗漏（Red Flags）` → `## Gotchas`
- [x] 4.5 重命名 `test-quality/SKILL.md`：`## 常见遗漏（Red Flags）` → `## Gotchas`

## 5. OpenCode 平台适配调研

- [x] 5.1 使用 Context7 查询 OpenCode 文档，确认持久化数据目录路径（等价 `${CLAUDE_PLUGIN_DATA}`）和 skill 触发统计 hook 机制
- [x] 5.2 将调研结论写入 `skill-governance.md` §11 第二批完成状态说明

## 6. 文档同步

- [x] 6.1 更新 `skill-governance.md` §11 第二批状态为实施中（附日期 2026-06-18），标注各交付物完成情况

## 7. 验证

- [x] 7.1 确认 knowledge-curator SKILL.md 包含完整的 6 步工作流（含 Evolution 检查 + Stale 检测）
- [x] 7.2 确认 code-reviewer SKILL.md ≤ 150 行 + 3 个 references 文件存在
- [x] 7.3 确认 arch-guardian SKILL.md ≤ 150 行 + 2 个 references 文件存在
- [x] 7.4 确认 5 个 Skill 的 Gotchas 段标题已统一为 `## Gotchas`（不再有"常见陷阱"或"常见遗漏"标题）
- [x] 7.5 `pnpm test` 全部通过（零回归）
