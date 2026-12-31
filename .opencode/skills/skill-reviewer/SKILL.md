---
name: skill-reviewer
description: 当需要审查 Skill 文件质量、检查编号连续性、跨 Skill 合约、内部一致性和 Anthropic 最佳实践合规时使用
category: code-quality-review
status: active
created: 2026-06-18
updated: 2026-06-18
---

# Skill 质量审查

## 概述

对 `.opencode/skills/<name>/SKILL.md` 执行系统化的多维度质量审查，加载 `openspec/specs/global/skill-quality-guide.md` 作为审查标准。§A 机械规则可确定性判断，§B 审查原则需 AI 判断。

## 触发时机

- 由 `knowledge-curator` agent 在步骤 5 自动加载（轻型模式，仅审查本次变更涉及的 Skill）
- 由 `knowledge-curator` agent 在全量模式下加载（审查全部 Skill）
- 手动：用户说"审查 skill 质量"或"skill review"时

## 输入

- `targetSkills`：`"all"` | 单个 skill 名 | 从 `modifiedFiles` 推断的列表

## 工作流

### 步骤 1：确定审查范围

1. 若 `targetSkills = "all"` → 扫描 `.opencode/skills/*/SKILL.md` 全部
2. 若指定名称 → 审查单个 Skill
3. 若从 `modifiedFiles` 推断 → 提取路径中 `.opencode/skills/<name>/` 的 `<name>`，去重
4. 若无匹配 → 返回「无 Skill 变更，跳过审查」

### 步骤 2：执行 §A 机械规则（A1~A7）

加载 `skill-quality-guide.md`，对每个目标 Skill 逐条检查：

1. 读取 Skill 的 SKILL.md 完整内容
2. 逐条应用 A1~A7：
   - **A1 编号连续性**：提取所有有序列表，检查数字是否从 1 开始连续递增，无跳号无半截编号，中文数字不混用
   - **A2 标题层级**：提取所有 `#` 标题，检查是否跳级（如 `## 直接到 ####`），同级标题结构一致
   - **A3 Frontmatter**：检查 YAML frontmatter 是否包含 `name` `description` `category` `status` `created` `updated` 六个字段且非空
   - **A4 description 触发句式**：检查 `description` 是否以「当……时使用」（中文）或「When…use」（英文）开头
   - **A5 引用存在性**：提取所有 `[text](../<path>/SKILL.md)` 格式链接，检查指向的物理文件是否存在
   - **A6 Gotchas 段**：检查是否存在 `## Gotchas` 标题，内容非占位注释（`<!-- 暂无...`）
   - **A7 references/ 声明**：若 `.opencode/skills/<name>/references/` 目录存在且非空，检查 SKILL.md 是否以列表声明其中所有文件及用途
3. 每条输出：`[PASS]` 或 `[FAIL]` + 违规位置（`文件名:行号`）+ 证据
4. 对 A1/A3/A5 的 FAIL 标记为 `CRITICAL`
5. 对 A2/A4/A6/A7 的 FAIL 标记为 `WARN`

### 步骤 3：执行 §B 审查原则（B1~B4）

加载 Skill 完整内容，逐条判断：

1. **B1 内部一致性**：扫两处段落是否表述了相同指令（语义比对）；搜索多处的同一判断标准定义是否一致；搜索强制词 vs 可选词的冲突；扫描职责描述重叠的步骤
2. **B2 跨 Skill 合约**（需额外读取 cto-orchestrate 和被引用的 skill）：检查引用 skill 的 frontmatter `name` 是否一致；检查前置依赖声明；检查集成链路声明；检查职责边界声明
3. **B3 Anthropic 合规**：搜索通用编程知识关键词；搜索过度僵化序列
4. **B4 信息密度**：统计行数 80~200 为健康；检查 references/ 内文件是否已被 SKILL.md 全文重复；检查 references/ 声明是否包含触发条件

**审查输出格式**：

```markdown
## 🔍 Skill 质量审查报告

**审查范围**: <scope>
**审查时间**: <YYYY-MM-DD HH:mm>

### CRITICAL (N 项)

| 规则 | Skill | 位置 | 说明 |
|------|-------|------|------|

### WARN (N 项)

| 规则 | Skill | 位置 | 说明 |
|------|-------|------|------|

### 统计

- 审查 Skill 数: N
- 通过: N
- CRITICAL: N
- WARN: N
```

## 关联文档

- [skill-quality-guide.md](../../../openspec/specs/global/skill-quality-guide.md) — 审查标准（§A 7 规则 + §B 4 原则）
- [skill-governance.md](../../../openspec/specs/global/skill-governance.md) — Skill 全生命周期治理规范

## references/

本 Skill 的渐进披露文件，模型在需要时自行加载：

- [rule-checklist.md](references/rule-checklist.md) — §A 规则的逐项执行清单（A1~A7），供步骤 2 按序执行

## Gotchas

<!-- 暂无 Gotchas，将在 skill-reviewer 实战中积累 -->
