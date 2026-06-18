# Skill 质量审查机制 — 实施计划

> **For agentic workers**: REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal**: 创建 Skill 内容质量审查体系——原则指南 + skill-reviewer skill + knowledge-curator 集成 + capability-bootstrap 合规改造

**Architecture**: 新增 `skill-quality-guide.md` 作为审查标准（§A 7 条机械规则 + §B 4 条审查原则），新增 `skill-reviewer` skill 作为审查执行者，集成到 `knowledge-curator` 轻型模式步骤 5，在 `capability-bootstrap` 创建 Skill 时内建自查清单

**Tech Stack**: Markdown（SKILL.md、Spec 文档），YAML frontmatter

**Design Spec**: `docs/superpowers/specs/2026-06-18-skill-quality-review-design.md`

---

## 文件结构

| 操作 | 路径 | 说明 |
|------|------|------|
| Create | `openspec/specs/global/skill-quality-guide.md` | §A 7 规则 + §B 4 原则 |
| Create | `.opencode/skills/skill-reviewer/SKILL.md` | 审查执行者（3 步工作流）|
| Create | `.opencode/skills/skill-reviewer/references/rule-checklist.md` | 逐项检查清单 |
| Modify | `.opencode/skills/knowledge-curator/SKILL.md:149-310` | 插入步骤 5，原 5/6 顺延为 6/7 |
| Modify | `.opencode/skills/capability-bootstrap/SKILL.md:135-225` | 三处注入合规 |
| Modify | `openspec/specs/global/skill-governance.md:477-513,565-621,659-667` | 流程图 + 报告结构 + 治理矩阵 |

---

### Task 1: 创建 `skill-quality-guide.md`（审查标准）

**Files:**
- Create: `openspec/specs/global/skill-quality-guide.md`

- [ ] **Step 1: 创建目录（若需）**

```bash
mkdir -p openspec/specs/global
```

- [ ] **Step 2: 写入完整的审查指南**

```markdown
# Skill 质量审查指南

> 定义 Skill 内容质量的审查标准。与 `skill-governance.md`（管生命周期）互补，本指南聚焦 **Skill 写得对不对**。
>
> 使用方：`skill-reviewer` skill（由 `knowledge-curator` agent 加载）

## §A：可自动化规则（Mechanical Rules）

skill-reviewer 可确定性地判断对错。

| ID | 规则 | 级别 | 说明 |
|----|------|------|------|
| **A1** | 有序列表编号连续 | CRITICAL | `1. → 4.` 跳号、`1.b` 半截编号、中文数字混用（`零`/`〇`）均违规 |
| **A2** | 标题层级不跳 | WARN | `## → ####` 跳过 `###` 违规；同级标题保持树形结构一致 |
| **A3** | Frontmatter 必填字段齐全 | CRITICAL | `name` `description` `category` `status` `created` `updated` 六字段全有、非空 |
| **A4** | `description` 使用触发句式 | WARN | 必须以"当……时使用"（中文）或"When…use"（英文）开头，禁止摘要式 |
| **A5** | 引用的 Skill/Agent 存在 | CRITICAL | Markdown 链接 `[name](../<path>/SKILL.md)` 指向的目标文件必须实际存在 |
| **A6** | `## Gotchas` 段存在且非空 | WARN | 段标题必须为 `## Gotchas`（非等效段），且内容非占位注释（`<!-- 暂无...`） |
| **A7** | `references/` 声明完整 | WARN | 若 `references/` 目录存在，SKILL.md 必须以列表声明其中所有文件及用途 |

## §B：审查原则（Review Principles）

需 AI 或人工判断，不可机械化。

### B1：内部一致性

> 一个 Skill 内部不应有逻辑重复，不应自相矛盾。

| 检查项 | 判定方法 |
|--------|---------|
| 语义重复 | 搜索同一 Skill 内两处段落是否表述了相同的指令或规则。措辞不同也算——比对的是语义而非字面 |
| 判定标准不一致 | 若 Skill 在多处定义了同一判断标准，检查是否一致 |
| 自相矛盾 | 搜索强制词（必须/禁止/SHALL/SHALL NOT）和可选词（可/建议/MAY/SHOULD），检查同一主题上是否有冲突 |
| 步骤边界模糊 | 若 Skill 有两个步骤的职责描述高度重叠，标记建议合并或重新划分 |

审查级别：**WARN**

### B2：跨 Skill 合约正确性

> Skill 对外部世界的声明必须成立。

| 合约类型 | 检查项 | 判定方法 |
|---------|--------|---------|
| 引用完整性 | A5 检查链接是否存在；B2 附加检查：引用的 skill 名称与其 frontmatter `name` 字段是否一致 | 读引用文本 → 查目标 SKILL.md 的 `name` 字段 |
| 前置依赖声明 | 若 Skill A 声称"在 B 之后运行"，检查 B 是否确实在 CTO 编排中被调用在 A 之前 | 读 A 的前置声明 → 检查 cto-orchestrate 对应流程 |
| 集成链路完整 | 若 Skill 在"集成方式"段描述了自己的触发位置，检查 CTO 编排是否对应 | 读 Skill 的集成声明 → 交叉验证 cto-orchestrate |
| 职责边界声明 | 若 Skill 申明"我不检查 X（那是 Y 的职责）"，检查 Y 是否确实声明了对 X 的职责 | 双向交叉引用验证 |

审查级别：**CRITICAL**（合约破裂 = 系统行为不确定）

### B3：Anthropic 最佳实践合规

| 原则 | 检查项 | 判定方法 |
|------|--------|---------|
| Don't State the Obvious | Skill 是否在教模型已知的通用知识？ | 搜索通用编程概念关键词 |
| Avoid Railroading | Skill 是否给出了过度僵化的决策树？ | 搜索强制序列模式——步骤间无逻辑依赖则可能是 Railroading |
| Description 是触发条件 | `description` 场景是否精确匹配？ | A4 检查格式，B3 检查语义 |

审查级别：**WARN**

### B4：信息密度与渐进披露

> 保护 AI 的判断力带宽。

| 检查项 | 标准 |
|--------|------|
| SKILL.md 行数 | 80~200 行为健康区间 |
| 策略性省略 | 搜索通用知识关键词 → 发现即违规 |
| references/ 必要性 | 检查 references/ 中每个文件——其内容是否在 SKILL.md 中已被全文重复？ |
| 加载路径 | 检查 SKILL.md 是否声明了所有 references/ 文件及触发条件 |

审查级别：**WARN**

## 审查级别汇总

| 级别 | 触发规则 | 含义 |
|------|---------|------|
| CRITICAL | A1、A3、A5、B2 | 阻断性错误：编号混乱、引用死链、合约破裂 |
| WARN | A2、A4、A6、A7、B1、B3、B4 | 建议修复：内容问题、合规偏离 |

## Anthropic 最佳实践自洽

| 原则 | 本指南的处理 |
|------|------------|
| Don't State the Obvious | 规则仅检查格式/结构/合约，不教模型怎么写 Skill |
| Avoid Railroading | 自查是清单不是决策树，创建者可跳过 |
| 先放行后观察 | 自查无 FAIL 概念，不阻止创建 |
| Description 是触发条件 | A4 检查格式、B3 检查语义 |
| Gotchas 是高信号 | A6 检查 Gotchas 段存在且非空 |
| 渐进披露 | A7 检查 references/ 声明；B4 检查信息密度 |
```

- [ ] **Step 3: 验证文件完整性**

```bash
# 检查文件存在且非空
wc -l openspec/specs/global/skill-quality-guide.md
# 预期：> 80 行

# 检查核心章节存在
grep -c "§A" openspec/specs/global/skill-quality-guide.md
grep -c "§B" openspec/specs/global/skill-quality-guide.md
grep -c "A1\|A2\|A3\|A4\|A5\|A6\|A7" openspec/specs/global/skill-quality-guide.md
grep -c "B1\|B2\|B3\|B4" openspec/specs/global/skill-quality-guide.md
```

- [ ] **Step 4: Commit**

```bash
git add openspec/specs/global/skill-quality-guide.md
git commit -m "feat: add skill-quality-guide.md — Skill 内容质量审查标准"
```

---

### Task 2: 创建 `skill-reviewer` skill

**Files:**
- Create: `.opencode/skills/skill-reviewer/SKILL.md`
- Create: `.opencode/skills/skill-reviewer/references/rule-checklist.md`

- [ ] **Step 1: 创建目录**

```bash
mkdir -p .opencode/skills/skill-reviewer/references
```

- [ ] **Step 2: 创建 `SKILL.md`**

```markdown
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
   - **A4 description 触发句式**：检查 `description` 是否以"当……时使用"（中文）或"When…use"（英文）开头
   - **A5 引用存在性**：提取所有 `[text](../<path>/SKILL.md)` 格式链接，检查指向的物理文件是否存在
   - **A6 Gotchas 段**：检查是否存在 `## Gotchas` 标题，内容非占位注释（`<!-- 暂无...`）
   - **A7 references/ 声明**：若 `.opencode/skills/<name>/references/` 目录存在且非空，检查 SKILL.md 是否以列表声明其中所有文件及用途
3. 每条输出：`[PASS]` 或 `[FAIL]` + 违规位置（`文件名:行号`）+ 证据
4. 对 A1/A3/A5 的 FAIL 标记为 `CRITICAL`
5. 对 A2/A4/A6/A7 的 FAIL 标记为 `WARN`

### 步骤 3：执行 §B 审查原则（B1~B4）

加载 Skill 完整内容，逐条判断：

1. **B1 内部一致性**：
   - 扫两处段落是否表述了相同指令（语义比对，非字面匹配）
   - 搜索多处的同一判断标准定义是否一致
   - 搜索强制词 vs 可选词的冲突
   - 扫描职责描述重叠的步骤
2. **B2 跨 Skill 合约**（需额外读取 cto-orchestrate 和被引用的 skill）：
   - 检查引用 skill 的 frontmatter `name` 是否与引用文本一致
   - 检查前置依赖声明：若 Skill A 说在 B 之后运行，验证 cto-orchestrate 对应流程
   - 检查集成链路声明：若 Skill 描述了自己的触发位置，验证 CTO 编排
   - 检查职责边界声明：Skill 说"我不检查 X"→ 验证 Y 是否声明了 X
3. **B3 Anthropic 合规**：
   - 搜索通用编程知识关键词（「什么是」「基础语法」「for 循环」等）
   - 搜索过度僵化序列（步骤间无逻辑依赖的强制顺序）
4. **B4 信息密度**：
   - 统计行数：80~200 为健康
   - 检查 references/ 内文件是否已被 SKILL.md 全文重复
   - 检查 references/ 声明是否包含触发条件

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

- [skill-quality-guide.md](../../openspec/specs/global/skill-quality-guide.md) — 审查标准（§A 7 规则 + §B 4 原则）
- [skill-governance.md](../../openspec/specs/global/skill-governance.md) — Skill 全生命周期治理规范

## Gotchas

<!-- 暂无 Gotchas，将在 skill-reviewer 实战中积累 -->
```

- [ ] **Step 3: 创建 `references/rule-checklist.md`**

```markdown
# skill-reviewer 规则检查清单

> 本文档是 `skill-quality-guide.md` §A 规则的逐项执行清单，供 skill-reviewer 在步骤 2 中按序执行。

## A1：有序列表编号连续

**检查步骤**：
1. 提取 SKILL.md 中所有以数字 + 英文句点开头的有序列表行（正则：`^\d+\.\s`）
2. 按出现顺序分组（每组以第一个 `1. ` 起始，遇到 `1. ` 重置）
3. 逐组检查：
   - 编号从 1 开始
   - 每步递增 1（1 → 2 → 3 → ...）
   - 无半截编号（如 `1.b`、`2a`）
   - 无中文数字（`一.` `二.` 等）
4. 中文字符检查：搜索 `零` vs `〇` 混用情况

**FAIL 条件**：任一组有序列表违反以上任一规则

## A2：标题层级不跳

**检查步骤**：
1. 提取所有 Markdown 标题行（正则：`^#{1,6}\s`）
2. 提取每个标题的层级（`#` 数量）
3. 遍历相邻标题对，检查：
   - 下级标题的层级 ≤ 上级标题 + 1（如 `## 后接 ###` OK，`## 后接 ####` 违规）
   - 同级标题在同一文件中的嵌套关系保持树形结构一致
4. 忽略代码块内的 `#` 行

**FAIL 条件**：存在跳级（差 > 1）

## A3：Frontmatter 必填字段齐全

**检查步骤**：
1. 检查 SKILL.md 是否以 `---` 开头（frontmatter 标记）
2. 提取 `---` ... `---` 之间的 YAML 内容
3. 检查以下 6 个字段是否存在且值非空：
   - `name`
   - `description`
   - `category`
   - `status`
   - `created`
   - `updated`
4. 验证 `status` 值为合法枚举：`draft` / `active` / `deprecated`
5. 验证 `category` 值为合法枚举：`library-api-reference` / `product-verification` / `data-fetching-analysis` / `code-scaffolding` / `code-quality-review` / `ci-cd-deployment` / `runbooks`

**FAIL 条件**：任一必填字段缺失、为空、或值不在合法枚举中

## A4：description 使用触发句式

**检查步骤**：
1. 读取 frontmatter 中 `description` 字段的值
2. 检查是否以「当」（中文）或「When」（英文）开头
3. 检查是否包含「时使用」或「use when」短语
4. 排除摘要式描述（如「代码审查守门员 — 对代码变更执行...」）

**FAIL 条件**：description 不满足触发句式

## A5：引用的 Skill/Agent 存在

**检查步骤**：
1. 提取所有指向其他 Skill 的 Markdown 链接：正则 `\[.*?\]\(\.\.\/[^)]+\/SKILL\.md\)`
2. 提取所有「加载 xxx skill」模式文本
3. 对每个引用：
   - 解析相对路径
   - 检查 `.opencode/skills/<name>/SKILL.md` 是否存在
   - 检查 agent 文件 `.opencode/agent/<name>.md` 是否存在（若是 agent 引用）
4. 记录不存在的引用

**FAIL 条件**：存在指向不存在文件的引用

## A6：Gotchas 段存在且非空

**检查步骤**：
1. 搜索 `## Gotchas` 标题
2. 若不存在 → 检查是否有等效段（`## 常见陷阱` `## Red Flags` `## 常见遗漏`）→ FAIL（需重命名为 `## Gotchas`）
3. 若存在 → 检查段内容：
   - 排除仅占位注释（`<!-- 暂无...` `<!-- TODO: ... -->`）
   - 排除空段（`## Gotchas` 后紧接下一标题）
4. 若内容为空或仅有占位 → FAIL

**FAIL 条件**：无 `## Gotchas` 段，或内容为占位

## A7：references/ 声明完整

**检查步骤**：
1. 检查 `.opencode/skills/<name>/references/` 目录是否存在且非空
2. 若 references/ 存在：
   - 列出目录中所有 `.md` 文件
   - 在 SKILL.md 中搜索每个文件名是否被提及
   - 检查 SKILL.md 是否以列表声明了 references/ 下所有文件及用途
3. 若 references/ 不存在 → 跳过

**FAIL 条件**：references/ 有文件但 SKILL.md 中未声明或声明不完整
```

- [ ] **Step 4: 验证 skill-reviewer 自身合规**

对 skill-reviewer 自身执行 A1~A7 自检：

```bash
# A1: 编号连续性
grep -n "^\d\+\." .opencode/skills/skill-reviewer/SKILL.md
# A2: 标题层级
grep -n "^#" .opencode/skills/skill-reviewer/SKILL.md
# A3: Frontmatter
head -8 .opencode/skills/skill-reviewer/SKILL.md
# A5: 引用存在性
grep "oid" .opencode/skills/skill-reviewer/SKILL.md | grep "\.md"
# A6: Gotchas 段
grep -A3 "Gotchas" .opencode/skills/skill-reviewer/SKILL.md
# A7: references/ 声明
grep "references/" .opencode/skills/skill-reviewer/SKILL.md
# A4: 验证 description 触发句式
head -3 .opencode/skills/skill-reviewer/SKILL.md
```

- [ ] **Step 5: 更新 Stale 检测豁免列表**

skill-reviewer 是 advisory skill（由 knowledge-curator 加载），需确认 `knowledge-curator/SKILL.md` 的 Stale 检测豁免列表中已包含或需添加 `skill-reviewer`。检查步骤 4c 豁免列表：

```bash
grep "skill-reviewer" .opencode/skills/knowledge-curator/SKILL.md
# 若无输出，需在后续 task 3 中添加
```

- [ ] **Step 6: Commit**

```bash
git add .opencode/skills/skill-reviewer/
git commit -m "feat: add skill-reviewer skill — Skill 内容质量审查执行者"
```

---

### Task 3: 修改 `knowledge-curator` — 新增步骤 5

**Files:**
- Modify: `.opencode/skills/knowledge-curator/SKILL.md`

- [ ] **Step 1: 读取当前步骤 4 结尾和步骤 5/6 边界**

当前结构（行 149~314）：
- 行 149: `### 步骤 4：Evolution 触发式检查`
- 行 252: `4. 汇总步骤 4a/b/c 的结果...`
- 行 256: `### 步骤 5：经验捕获`
- 行 275: `### 步骤 6：输出结构化报告`
- 行 312: `## Gotchas`

目标结构：
- `### 步骤 4：Evolution 触发式检查`（不变）
- `### 步骤 5：Skill 质量审查`（🆕 插入在步骤 4 之后）
- `### 步骤 6：经验捕获`（原步骤 5）
- `### 步骤 7：输出结构化报告`（原步骤 6，标题和文中引用同改）

- [ ] **Step 2: 插入步骤 5**

在行 254（`---` 分隔线）之后、行 256（`### 步骤 5：经验捕获`）之前，插入：

```markdown
---

### 步骤 5：Skill 质量审查 🆕

**目标**：检查本次变更涉及的 Skill 是否存在编号混乱、逻辑重复、跨 Skill 合约破裂等问题。

**前置条件**：仅当 `modifiedFiles` 包含 `.opencode/skills/**/SKILL.md` 时触发。否则跳过。

**操作**：

1. 从 `modifiedFiles` 提取受影响 Skill 名称列表：
   - 匹配模式：`.opencode/skills/<name>/SKILL.md`
   - 提取 `<name>` 部分，去重
   - 若无匹配 → 跳过，记录「本次变更不涉及 Skill 文件，跳过质量审查」
2. 通过 Task 工具加载 `skill-reviewer` skill，传入以下参数：
   - `targetSkills`: `<步骤 1 提取的名称列表>`
   - 等待 skill-reviewer 返回结构化审查报告
3. 接收审查报告，提取结果：
   - CRITICAL 项 → 纳入步骤 7 整体报告的「概要」表新增行
   - WARN 项 → 纳入步骤 7 整体报告的「概要」表新增行
   - 在「详情」段追加 Skill 质量审查的变更说明

**跳过条件**：
- 本次变更不涉及任何 `.opencode/skills/` 文件 → 记录「无需审查」

> **设计理由**：质量审查放在 Evolution 之后、经验捕获之前——Evolution 关心「该不该升级」，Quality 关心「写没写对」，两者正交。仅当 Skill 文件被修改时才触发，避免无效扫描。
```

- [ ] **Step 3: 重编号步骤 5→6，步骤 6→7**

将 `### 步骤 5：经验捕获` 改为 `### 步骤 6：经验捕获`

将 `### 步骤 6：输出结构化报告` 改为 `### 步骤 7：输出结构化报告`

- [ ] **Step 4: 更新步骤 7 报告模板中的概要表**

在步骤 7（原步骤 6）的报告模板「概要」表中，新增一行（放在 `Stale 检测` 行之后，因为 Skill 质量审查在步骤 4 Evolution 之后、步骤 5 执行）：

```markdown
| Stale 检测 | <N 个 stale WARN / 无 stale> |
| Skill 质量审查 | <审查 N 个 Skill / CRITICAL M 项 / WARN K 项 / 跳过> |    ← 🆕
```

- [ ] **Step 5: 更新步骤 7 中所有内部引用**

步骤 7（原步骤 6）文中有对"步骤 1-5"的引用：
- 行 277（原）：`将步骤 1-5 的结果汇总` → `将步骤 1-6 的结果汇总`

- [ ] **Step 6: 更新 Stale 检测豁免列表（步骤 4c）**

在步骤 4c 的 Subagent Skill 豁免列表中添加 `skill-reviewer`：
- 行 240（原）：`**Subagent Skill 豁免**：\`arch-guardian\`、\`code-reviewer\`、\`security-scanner\`、\`test-quality\`、\`knowledge-curator\``
- 改为：`**Subagent Skill 豁免**：\`arch-guardian\`、\`code-reviewer\`、\`security-scanner\`、\`test-quality\`、\`knowledge-curator\`、\`skill-reviewer\`（由 knowledge-curator agent 加载，引用计数不反映实际使用）`

- [ ] **Step 7: 验证修改结果**

```bash
# 检查步骤编号正确
grep "^### 步骤" .opencode/skills/knowledge-curator/SKILL.md
# 预期输出:
# ### 步骤 1：README 同步
# ### 步骤 2：架构总览同步
# ### 步骤 3：知识层维护
# ### 步骤 4：Evolution 触发式检查
# ### 步骤 5：Skill 质量审查 🆕
# ### 步骤 6：经验捕获
# ### 步骤 7：输出结构化报告

# 检查概要表包含 Skill 质量审查行
grep "Skill 质量审查" .opencode/skills/knowledge-curator/SKILL.md
# 检查步骤引用已更新
grep "步骤 1-6" .opencode/skills/knowledge-curator/SKILL.md
```

- [ ] **Step 8: Commit**

```bash
git add .opencode/skills/knowledge-curator/SKILL.md
git commit -m "feat: add step 5 Skill Quality Review to knowledge-curator light mode"
```

---

### Task 4: 修改 `capability-bootstrap` — 三处注入合规

**Files:**
- Modify: `.opencode/skills/capability-bootstrap/SKILL.md`

- [ ] **Step 1: 注入点 ① — 更新步骤 3b 模板（Frontmatter 完整化）**

当前模板（行 139~153）只有 `name` + `description` 两个 frontmatter 字段。替换为含六字段 + Gotchas 的完整模板：

在行 139~153，将模板替换为：

```markdown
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
```

同时更新行 160~164 的「格式要求」部分：

**原**：
```markdown
**格式要求**：
- 前 3 行是 YAML frontmatter（`name` + `description`）
- 正文用中文
- 如果 skill 有规则配置，可在同目录下放 `{name}.json`
- 工作流步骤清晰，包含具体的命令、工具调用、检查点
```

**改为**：
```markdown
**格式要求**：
- YAML frontmatter 必填六字段：`name`、`description`（触发句式）、`category`、`status: draft`、`created`、`updated`
- 正文用中文
- 如果 skill 有规则配置，可在同目录下放 `{name}.json`
- 工作流步骤清晰，包含具体的命令、工具调用、检查点
- `## Gotchas` 段必含，初建时可占位 `<!-- TODO: 在实际使用中积累 Gotchas -->`
- 若含 `references/` 目录，SKILL.md 必须声明其中所有文件及用途
```

- [ ] **Step 2: 注入点 ② — 在步骤 4 后追加创建前 5 条自查**

在当前「步骤 4：确认生成内容」（行 200~208）之后、「步骤 5：走 OpenSpec 流程」（行 210）之前，插入：

```markdown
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
```

- [ ] **Step 3: 注入点 ③ — 在步骤 5 后追加可选深度审查**

在当前「步骤 5：走 OpenSpec 流程」之后（行 227 的 `### 步骤 6：更新能力文档` 之前），插入：

```markdown
#### 5-a. 【可选】深度质量审查

在走 OpenSpec 流程前，创建者可选地加载 `skill-reviewer` skill 做完整 A1~A7 + B1~B4 审查：

> 通过 Task 工具加载 `skill-reviewer` skill，传入 `targetSkills: <当前 skill 名>`。
> skill-reviewer 将加载 `openspec/specs/global/skill-quality-guide.md` 为审查标准，输出结构化审查报告。

- 若发现 CRITICAL 项 → 建议修复后再走 OpenSpec
- 若仅有 WARN 项 → 可先走流程，后续迭代修复
- 若无问题 → 进入步骤 5（OpenSpec）

> 此步骤是**可选的**，不强制。`knowledge-curator` 步骤 5 在每次涉及 Skill 的变更后会自动执行完整审查。
```

- [ ] **Step 4: 步骤编号调整**

由于在步骤 4 后插入了 `4-a`，在步骤 5 后插入了 `5-a`，确认这些子步骤编号不破坏主步骤的连续编号（4 → 5 → 6）。

```bash
# 验证主步骤编号
grep "^### 步骤" .opencode/skills/capability-bootstrap/SKILL.md
```

- [ ] **Step 5: Commit**

```bash
git add .opencode/skills/capability-bootstrap/SKILL.md
git commit -m "feat: inject skill quality self-checks into capability-bootstrap"
```

---

### Task 5: 同步更新 `skill-governance.md`

**Files:**
- Modify: `openspec/specs/global/skill-governance.md`

- [ ] **Step 1: 更新 §8.2 轻型模式流程图（三处改动）**

**改动 1**：在原步骤 4 之后插入新步骤 5 的描述：

原来（行 504~512）：
```
步骤 4: Evolution 触发式检查（④ 轻型）
  ├─ ...
  └─ 记录: [升格建议 / 无需操作]

步骤 5: 输出轻型报告
  └─ 嵌入 CTO 完工报告的 "Knowledge Curator" 段落
```

改为：
```
步骤 4: Evolution 触发式检查（④ 轻型）
  ├─ 扫描新 lesson 的 topic → 同一 topic 已有 2+ lesson？
  │   └─ 是 → 标记 EVOLUTION_READY，建议升格为 pattern
  ├─ 检查新 lesson 的 related_skills → 对应 Skill Gotchas 需更新？
  │   └─ 是 → 推送 gotcha 到 Skill 的 ## Gotchas 段
  └─ 记录: [升格建议 / 无需操作]

步骤 5: Skill 质量审查（⑤ 🆕）
  ├─ 识别受影响 Skill — 从 modifiedFiles 中提取 .opencode/skills/<name>/ 路径
  │   └─ 若本次变更不涉及 Skill 文件 → 跳过
  ├─ 加载 skill-reviewer skill
  ├─ 执行 §A 机械规则 (A1~A7)
  ├─ 执行 §B 审查原则 (B1~B4)
  └─ 记录: [审查 N 个 Skill / CRITICAL M 项 / WARN K 项 / 跳过]

步骤 6: 经验捕获（②）
  ├─ lesson 判定 — 是否值得记录？
  │   ...
  └─ 记录: [已记录 lesson-NNN / 无需记录]

步骤 7: 输出轻型报告
  └─ 嵌入 CTO 完工报告的 "Knowledge Curator" 段落
```

**注意**：原步骤 5「输出轻型报告」→ 步骤 7，原步骤 2「Experience Capture」的描述内容移至新步骤 6。需要重新排列步骤块以保持语义连贯。

**更简化的替代方案**（推荐）：仅在原步骤 4 和原步骤 5 之间插入步骤 5，步骤 2 保持不变重新编号。实际上，当前轻型模式流程图（§8.2）的步骤顺序与 knowledge-curator SKILL.md 中的实际工作流一致。我们只需要：

将行 509~512：
```
步骤 5: 输出轻型报告
  └─ 嵌入 CTO 完工报告的 "Knowledge Curator" 段落
```

改为：
```
步骤 5: Skill 质量审查（⑤ 🆕）
  ├─ 识别受影响 Skill — 从 modifiedFiles 中提取 .opencode/skills/<name>/ 路径
  │   └─ 若本次变更不涉及 Skill 文件 → 跳过
  ├─ 加载 skill-reviewer skill
  ├─ 执行 §A 机械规则 (A1~A7)
  ├─ 执行 §B 审查原则 (B1~B4)
  └─ 记录: [审查 N 个 Skill / CRITICAL M 项 / WARN K 项 / 跳过]

步骤 6: 输出轻型报告
  └─ 嵌入 CTO 完工报告的 "Knowledge Curator" 段落
```

- [ ] **Step 2: 更新 §10.1 治理矩阵**

当前（行 667）：
```markdown
| **知识体系** | **knowledge-curator** | **Skill 生命周期、Gotcha 新鲜度、升格链** | **轻型每次变更 + 全量周期性** |
```

在知识体系行之后追加：
```markdown
| **Skill 质量** | **skill-reviewer (skill)** | **编号连续性、内部一致性、跨 Skill 合约、Anthropic 合规** | **轻型每次变更 + 全量周期性** |
```

- [ ] **Step 3: 更新 §9.1 报告结构**

在 STATS 段落之后（行 621 ```` ``` ```` 之后，行 622 `### 9.2 审查规则` 之前）插入：

```markdown

### SKILL_QUALITY (N 项) — Skill 内容质量 🆕

| 级别 | 数量 | 说明 |
|------|------|------|
| CRITICAL | N | 编号跳号 / 引用死链 / 跨 Skill 合约破裂 |
| WARN | N | 内部重复 / 内部矛盾 / Anthropic 合规 / 信息密度 |
```

- [ ] **Step 4: 验证修改结果**

```bash
# 检查 §8.2 步骤编号
grep -n "步骤 [0-9]" openspec/specs/global/skill-governance.md | head -20

# 检查 §10.1 治理矩阵新增行
grep "skill-reviewer" openspec/specs/global/skill-governance.md

# 检查 §9.1 报告结构新增段
grep "SKILL_QUALITY" openspec/specs/global/skill-governance.md
```

- [ ] **Step 5: Commit**

```bash
git add openspec/specs/global/skill-governance.md
git commit -m "docs: sync skill-governance.md with skill-quality-review mechanism"
```

---

### Task 6: 最终验证

- [ ] **Step 1: 全量文件存在性检查**

```bash
echo "=== 新建文件 ==="
ls -la openspec/specs/global/skill-quality-guide.md
ls -la .opencode/skills/skill-reviewer/SKILL.md
ls -la .opencode/skills/skill-reviewer/references/rule-checklist.md

echo "=== 修改文件 ==="
git diff --name-only HEAD~4..HEAD
```

- [ ] **Step 2: 自查 skill-quality-guide 被引用**

```bash
# skill-reviewer 中引用 guide
grep "skill-quality-guide.md" .opencode/skills/skill-reviewer/SKILL.md

# knowledge-curator 中引用 skill-reviewer
grep "skill-reviewer" .opencode/skills/knowledge-curator/SKILL.md

# capability-bootstrap 中引用 guide
grep "skill-quality-guide" .opencode/skills/capability-bootstrap/SKILL.md
```

- [ ] **Step 3: 验证 Anthropic 合规（B3 原则不违反）**

```bash
# 检查所有新增 SKILL.md 是否包含通用知识教学
echo "=== 检查 Don't State the Obvious ==="
grep -i "什么是\|基础语法\|for 循环\|Promise 基础" .opencode/skills/skill-reviewer/SKILL.md || echo "PASS: 无通用知识教学"

echo "=== 检查 Avoid Railroading ==="
grep -i "必须按以下顺序" .opencode/skills/skill-reviewer/SKILL.md || echo "PASS: 无僵化决策树"

echo "=== 检查 Description 触发句式 ==="
head -3 .opencode/skills/skill-reviewer/SKILL.md | grep "description:"
```

- [ ] **Step 4: 最终 commit（如有遗漏）**

```bash
git status
git diff --stat
```
```

