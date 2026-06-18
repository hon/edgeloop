## Why

第一批治理基础（frontmatter 标准化、Gotchas 段、lesson 字段升级、knowledge-curator 改名）已落地，治理基础设施就绪。但 knowledge-curator 仍只执行文档同步与经验捕获，缺少 governance spec §8.2 定义的核心能力——Evolution 触发式检查（topic 聚合 → pattern 升格候选、Gotcha 反向推送）。同时，首批 2 个 Skill 的文件夹化改造（渐进披露）和 OpenCode 平台能力调研也应推进，解除第三批完整闭环的阻塞。

## What Changes

1. **knowledge-curator 轻型模式扩展**：在现有 5 步工作流基础上新增「步骤 4：Evolution 触发式检查」和 stale 检测
   - Topic 聚合：扫描 `knowledge/lessons/` 中所有 lesson 的 `topic` 字段，同一 topic ≥ 2 → 标记 `EVOLUTION_READY`
   - Gotcha 推送：检查 lesson 的 `related_skills` 反向引用，将 `gotcha` 写入对应 Skill 的 `## Gotchas` 段（替换占位注释）
   - Stale 检测：检查 active Skill 的 `updated` 距今 > 90 天 → 在报告中输出 WARN
   - `## Gotchas` 等效段统一重命名：5 个 `## 常见陷阱/常见遗漏（Red Flags）` → `## Gotchas`
2. **Skill 文件夹化试点**：`code-reviewer` + `arch-guardian` 按 §3.1 标准目录结构改造
   - SKILL.md 瘦身到 80-150 行（保留核心流程指令）
   - 详细规则/清单/示例提取到 `references/` 子目录
   - SKILL.md 中声明 `references/` 文件清单
3. **OpenCode 平台适配调研**：确认持久化数据目录路径和触发统计 hook 机制可用性，输出调研结论

## Capabilities

### Modified Capabilities

- `skill-governance`：§11 第二批状态更新为实施中/已完成
- `knowledge-curator`：SKILL.md 新增步骤 4（Evolution 触发式检查 + Stale 检测）+ 等效段重命名逻辑

## Impact

- **Skill 文件**：`knowledge-curator/SKILL.md`（新增 ~60 行 Evolution 检查逻辑）、`code-reviewer/SKILL.md`（瘦身 ~100 行 + 新增 `references/`）、`arch-guardian/SKILL.md`（瘦身 ~40 行 + 新增 `references/`）
- **新文件**：`knowledge-curator/references/`（按需）、`code-reviewer/references/`（~3 文件）、`arch-guardian/references/`（~2 文件）
- **受影响 Skill Gotchas 段**：5 个等效段重命名 + 部分占位 Gotchas 被 lesson gotcha 替换
- **Spec 文档**：`skill-governance.md` §11 第二批状态更新
