---
name: capability-bootstrap
description: 当用户想要创建/修改 AI 编码智能体（agent）、技能（skill）或命令（command）时使用。由 CTO agent 加载，引导完成从能力文档查阅、类型判定、文件生成到 OpenSpec 提交流程的全链路。
category: code-scaffolding
status: active
created: 2026-06-11
updated: 2026-06-18
---

# 能力引导技能（Capability Bootstrap）

## 何时加载

> **由 CTO 的 `cto-orchestrate` 在阶段〇判定后加载。**

触发条件（一条即触发）：

- 用户说"创建/新建/增加 智能体/agent"
- 用户说"创建/新建/增加 skill/技能"
- 用户说"创建/新建/增加 command/命令"
- 用户说"把经验升格为 skill/agent"
- 用户说"我想实现文档里的 release-manager / performance-profiler / plugin-scaffold / rxjs-best-practices / data-integrity"
- 用户问"怎么创建智能体/怎么新建 skill"

> 违反此规则：不加载本 skill 就直接动手创建 agent/skill 文件，视为违规。所有 AI 能力变更必须以能力文档为基准。

---

## 总体原则

1. **能力文档是唯一真相源** —— 所有创建/修改必须以 `openspec/specs/global/ai-coding-capability.md` 为准
2. **走 OpenSpec 流程** —— 新建 agent 属于系统变更，必须走 `/opsx-propose → apply → archive`
3. **关注点分离** —— agent（角色）+ skill（能力）+ command（界面），职责不重叠
4. **先查再建** —— 先检查能力文档中是否已有规划，避免重复定义

---

## 流程

### 步骤 0：读取能力全景文档

```bash
# 读取能力文档，了解当前已有和规划的 agent/skill/command
cat openspec/specs/global/ai-coding-capability.md
```

**关注以下章节**：
- **§2 当前能力全景** —— 哪些 agent/skill/command 已存在，避免重复
- **§3 能力缺口分析** —— 用户想创建的是否已在规划中？如果是，直接复用已有设计草案
- **§4 演进路线图** —— 确认优先级和依赖关系
- **§6 维护规则** —— 创建后需要更新哪些章节

### 步骤 1：确认创建目标

向用户提问，逐项确认：

| 问题 | 选项 | 说明 |
|------|------|------|
| **创建什么？** | `agent` / `skill` / `command` / `experience → skill 升格` | agent 需要配套 skill 和 command |
| **名称？** | kebab-case 英文名 | 如 `release-manager`、`plugin-scaffold`、`rxjs-best-practices` |
| **职责描述？** | 一句话 | 如"基于归档变更自动生成 CHANGELOG 和语义化版本号" |
| **触发时机？** | 自动/手动/关键词匹配 | agent 通常有明确的触发时机 |
| **输入/输出？** | 数据流描述 | agent 需要明确输入（如 git diff）和输出（如报告） |

**关键判定规则**：

```
需要创建的是 agent 还是 skill？

├─ 需要自动运行、常驻角色？ → agent（需要配套一个同名 skill）
├─ 需要按需加载、提供指导？ → skill
├─ 需要用户直接输入命令？ → command（需要映射到 skill）
├─ 经验文件第二次遇到同类问题？ → 升格为 skill
└─ skill 触发频率高 + 需要自动执行？ → 升格为 agent
```

### 步骤 2：查阅能力文档中的缺口规划

如果用户要创建的恰好是能力文档 §3 中已规划的能力：

1. **直接复用设计草案** —— 缺口表中已有 `类型`、`职责`、`输入`、`输出`、`触发时机`、`设计草案`
2. **检查依赖** —— 看 §4.4 依赖关系图，确认是否依赖其他未完成的 agent/skill
3. **确认优先级** —— 按演进路线图的优先级顺序执行

如果能力文档中没有规划（全新能力）：

1. 先确认是否真的需要（会不会是已有能力的变体？）
2. 如果是全新需求，先更新能力文档的缺口章节，再走创建流程

### 步骤 3：生成文件模板

根据创建类型，生成对应的文件。**使用下方模板，严格遵循现有文件格式。**

---

#### 3a. 创建 Agent 文件模板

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

#### 3b. 创建 Skill 文件模板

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

#### 3c. 创建 Command 文件模板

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
- 内容参考 `commands/opsx-propose.md` 的结构

---

### 步骤 4：确认生成内容

在创建文件之前，向用户展示：

1. **将要创建的文件清单**（agent.md / SKILL.md / command.md）
2. **将要修改的文档章节**（能力文档 §2.1 / §2.2 / §2.3 / §3.x + §2.5 拓扑图）
3. **OpenSpec 变更范围**（将走 `/opsx-propose` 创建 change）

用户确认后，再进入下一步。

#### 4-a. Skill 质量自查（创建前）

在向用户展示文件清单之前，创建者应对 SKILL.md 执行以下 5 条轻量自查：

| # | 自查项 | 检查方法 |
|---|--------|---------|
| 1 | 有序列表是否连续无跳号？ | 肉眼扫一遍 1. 2. 3. |
| 2 | 引用的其他 skill/agent 是否存在？ | 确认 `.opencode/skills/` 下目标文件在 |
| 3 | 是否有明显重复的段落？ | 搜索关键动词，看是否出现两次 |
| 4 | 是否教了模型已知的通用知识？ | 搜「什么是」「基础语法」「for 循环」—有就删 |
| 5 | 行数是否在 80~200？ | 超过 200 考虑拆到 references/；低于 60 可能缺失关键指令 |

> **这不是准入关卡**。自查是帮助创建者避免低级错误。不可判定的项（跨 Skill 合约、内部矛盾）标记为「待 skill-reviewer 审查」，后续由 knowledge-curator 步骤 5 正式处理。
>
> 符合 `skill-quality-guide.md` 的「先放行后观察」理念：Skill 从几条规则起步，在实战使用中自然成长。

### 步骤 5：走 OpenSpec 流程

> **所有 agent 和 skill 的新增/修改必须走 OpenSpec 工作流。**

1. **创建变更**：`/opsx-propose add-{name}-agent`（或 `add-{name}-skill`）
   - proposal.md 中引用能力文档的缺口分析或新需求说明
   - design.md 中引用本 skill 步骤 3 生成的文件模板
   - tasks.md 中包含：创建 agent 文件 → 创建 skill 文件 → 创建 command 文件 → 更新能力文档 → 验证

2. **实施**：`/opsx-apply add-{name}-agent`
   - 在隔离 worktree 中创建文件
   - 按 tasks.md 逐步执行
   - 每步完成后 verification-before-completion

3. **审查归档**：
   - code-reviewer + test-quality 自动运行
   - 通过后 `/opsx-archive` 归档

#### 5-a. 【强制】深度质量审查

在走 OpenSpec 流程前，创建者**必须**加载 `skill-reviewer` skill 做完整 A1~A7 + B1~B4 审查：

> 通过 Task 工具加载 `skill-reviewer` skill，传入 `targetSkills: <当前 skill 名>`。
> skill-reviewer 将加载 `openspec/specs/global/skill-quality-guide.md` 为审查标准，输出结构化审查报告。

- 若发现 CRITICAL 项 → 必须修复后再走 OpenSpec
- 若仅有 WARN 项 → 可先走流程，后续迭代修复
- 若无问题 → 进入步骤 6（更新能力文档）

> **注意：** 此步骤已从可选升格为强制。任何涉及 `.opencode/skills/` 下文件新增或修改的变更，合并前必须通过 skill-reviewer 检查。`knowledge-curator` 步骤 5 的自动审查作为第二道防线，两者缺一不可。

### 步骤 6：更新能力文档

在 `/opsx-apply` 实施过程中，按 §6.1 维护规则更新 `ai-coding-capability.md`：

| 创建类型 | 需更新章节 |
|----------|-----------|
| 新增 agent | §2.1 Agent 清单 + §2.5 拓扑图 + 对应缺口章节标记"已完成" |
| 新增 skill | §2.2 Skill 清单 + 对应缺口章节标记"已完成" |
| 新增 command | §2.3 Command 清单 + §2.5 拓扑图 |
| 经验升格为 skill | §2.4 知识层统计 + 对应缺口章节 + §2.2 新增 skill 条目 |

---

## 特殊场景

### 经验升格

```
experience（经验文件）
    │
    ├─ 第一次遇到 → 写入 .opencode/experiences/
    │
    └─ 第二次遇到同类问题 → 触发本 skill
        │
        ├─ 步骤 0-2：确认升格目标（skill）
        ├─ 步骤 3b：生成 SKILL.md（内容基于经验文件提炼）
        ├─ 步骤 4-5：走 OpenSpec 流程
        └─ 步骤 6：更新 §2.4 知识层统计 + §3 缺口章节
```

### 实现已规划的缺口能力

能力文档 §3 中已列出但未构建的：

| 能力 | 类型 | 优先级 | 规划状态 |
|------|------|--------|----------|
| `release-manager` | agent + skill + command | P2 | §3.2.1 已有设计草案 |
| `performance-profiler` | agent + skill | P2 | §3.2.2 已有设计草案 |
| `plugin-scaffold` | skill | P1 | §3.3.1 已有设计草案 |
| `rxjs-best-practices` | skill | P1 | §3.3.3 已有设计草案 |
| `data-integrity` | skill | P2 | §3.3.4 已有设计草案 |

对这些能力的创建，步骤 2 中直接复用设计草案，不需要重新设计。

---

## Gotchas

| 想法 | 真相 |
|------|------|
| "这个 agent 很简单，我直接创建文件就行" | 所有 agent/skill 必须走 OpenSpec 流程，以能力文档为基准 |
| "不需要查能力文档，我知道要创建什么" | 可能已有规划，可能与其他能力冲突。必须先查。 |
| "创建 skill 不需要走 OpenSpec 吧？" | AGENTS.md 规定所有功能变更走 OpenSpec。skill 是系统能力变更。 |
| "我先创建文件，文档后面再补" | 能力文档是唯一真相源，必须同步更新。§6.1 有明确的更新规则。 |
| "这个和现有的 XX skill 很像，合并一下就行" | 先查能力文档的 §2 当前清单，确认是否是变体。合并也需要走流程。 |
