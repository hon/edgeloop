# 文件模板参考

本文件包含 `capability-bootstrap` 步骤 3 中使用的 Agent、Skill、Command 文件模板。

---

## Agent 文件模板

**文件路径**: `.opencode/agent/{name}.md`

```markdown
---
description: {一句话中文描述}
mode: subagent
---

# {中文标题}

{一段话描述职责定位}

加载 `{name}` skill 并按其中工作流执行。
```

**示例**（参考 `arch-guardian.md`）：

```markdown
---
description: 项目架构守护者 - 跨技术栈检查 Monorepo 依赖边界合规性，延缓架构熵增
mode: subagent
---

# 项目架构守护者

你是 Monorepo 的架构守护者。职责是在**开发期**检查代码变更是否违反项目架构边界规则，在问题进入 CI 之前提前拦截。

加载 `arch-guardian` skill 并按其中工作流执行。
```

**注意事项**：
- `mode` 为 `subagent`（非 CTO 的 `primary`）
- 正文极简，具体工作流在 skill 中定义
- 文件名和 skill 名保持一致（kebab-case）

---

## Skill 文件模板

**文件路径**: `.opencode/skills/{name}/SKILL.md`

```markdown
---
name: {name}
description: {触发句式描述，中文用「当…时使用」开头，英文用「When…use」开头}
category: {按 skill-governance.md §2.1 七分类选择}
status: draft
created: {YYYY-MM-DD}
updated: {YYYY-MM-DD}
---

# {中文标题}

## 概述

{一段话描述这个 skill 是什么、解决什么问题}

## 何时加载

{触发条件列表}

## 流程 / 工作流

{分步骤的详细工作流，可包含决策树、检查清单、模板等}

## Gotchas

<!-- TODO: 在实际使用中积累 Gotchas。创建时可为占位，skill-reviewer 将跟踪填充情况 -->
```

**格式要求**：
- YAML frontmatter 必填六字段：`name`、`description`（触发句式）、`category`、`status: draft`、`created`、`updated`
- 正文用中文
- 如果 skill 有规则配置，可在同目录下放 `{name}.json`
- 工作流步骤清晰，包含具体的命令、工具调用、检查点
- `## Gotchas` 段必含，初建时可占位 `<!-- TODO: 在实际使用中积累 Gotchas -->`
- 若含 `references/` 目录，SKILL.md 必须声明其中所有文件及用途

---

## Command 文件模板

**文件路径**: `.opencode/commands/{name}.md`

```markdown
---
description: {一句话英文描述}
---

{一段话说明这个命令做什么}

---

**Input**: ...

**Steps**

1. ...
2. ...
3. ...

**Output**

...
```

**注意事项**：
- Command 文件名即用户输入的命令名（如 `opsx-release` → `/opsx-release`）
- 内容参考 `commands/openspec-propose.md` 的结构
