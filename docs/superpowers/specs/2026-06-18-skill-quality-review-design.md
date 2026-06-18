# Skill 质量审查机制 — 设计文档

> 状态：待验收 | 创建：2026-06-18 | 关联：`openspec/specs/global/skill-governance.md`

## 1. 问题陈述

### 1.1 现有治理体系的缺口

`skill-governance.md` 已定义 Skill 全生命周期的治理规则（如何产生、组织、演化、废弃、验证），但聚焦于**知识资产健康度**（stale 检测、Gotcha 新鲜度、生命周期推进），不涵盖 **Skill 内容质量**。真实扫描发现以下三类问题正在发生：

| 问题类型 | 数量 | 典型案例 |
|---------|------|---------|
| **编号/顺序混乱** | 3 处 | `cto-orchestrate` 中 `〇`/`零` 混用；`openspec-apply-change` 的 `1→1.b→2` 编号跳跃 |
| **逻辑重复** | 6 处 | `security-scanner` 同一检查逻辑出现在两个类别下；`cto-orchestrate` Bug/功能流程 60% 重合 |
| **跨 Skill 矛盾/流程缺口** | 3 处 | `cto-orchestrate` 引用不存在的 `requesting-code-review`；`code-reviewer` 声明需 arch-guardian 先运行但功能流程未调用；`test-quality` 声明要运行但从未被 CTO 触发 |

危害最大的是**跨 Skill 矛盾**——Skill A 说"B 会先运行"，但 CTO 编排流程中 B 从未被调用。这种错误不会被任何现有机制检测到。

### 1.2 为什么不做纯自动化 Linter

三类问题中，仅编号混乱可被正则自动化。逻辑重复需要语义理解（同一逻辑用了不同措辞），跨 Skill 合约需要理解两个 Skill 之间的依赖关系。因此设计采用**原则性指南起步 + 内置分层结构，为自动化预留空间**。

---

## 2. 设计目标

1. 创建 `skill-quality-guide.md` 作为审查标准（§A 可自动化规则 + §B 需判断原则）
2. 创建 `skill-reviewer` skill 作为审查执行者
3. 集成到 `knowledge-curator` 轻型/全量模式中，不污染现有 Evolution 步骤
4. 在 `capability-bootstrap` 创建 Skill 时内建自查，但不设准入关卡
5. 同步更新 `skill-governance.md` 的治理矩阵
6. 所有设计不违反 Anthropic 最佳实践（Don't State the Obvious、Avoid Railroading、先放行后观察）

---

## 3. 核心产出物

| # | 产出物 | 路径 | 性质 |
|---|--------|------|------|
| 1 | Skill 质量审查指南 | `openspec/specs/global/skill-quality-guide.md` | 原则指南（§A 7 规则 + §B 4 原则） |
| 2 | skill-reviewer skill | `.opencode/skills/skill-reviewer/SKILL.md` + `references/rule-checklist.md` | 审查执行者 |
| 3 | knowledge-curator 步骤 5 | `.opencode/skills/knowledge-curator/SKILL.md` 修改 | 新增步骤 5「Skill 质量审查」 |
| 4 | capability-bootstrap 合规改造 | `.opencode/skills/capability-bootstrap/SKILL.md` 修改 | 三处注入合规自查 |
| 5 | skill-governance 同步更新 | `openspec/specs/global/skill-governance.md` 修改 | §10.1 治理矩阵 + §8.2 流程图 + §9.1 报告结构 |

---

## 4. 审查规则设计

### 4.1 §A：可自动化规则（Mechanical Rules）

skill-reviewer 可确定性地判断对错。

| ID | 规则 | 级别 | 说明 | 触因 |
|----|------|------|------|------|
| **A1** | 有序列表编号连续 | CRITICAL | `1. → 4.` 跳号、`1.b` 半截编号、中文数字混用（`零`/`〇`）均违规 | cto-orchestrate、openspec-apply-change 已出现 |
| **A2** | 标题层级不跳 | WARN | `## → ####` 跳过 `###` 违规；同级标题保持树形结构一致 | knowledge-curator 行 252 已出现 |
| **A3** | Frontmatter 必填字段齐全 | CRITICAL | `name` `description` `category` `status` `created` `updated` 六字段全有、非空 | 第一批治理已落地 |
| **A4** | `description` 使用触发句式 | WARN | 以"当……时使用"（中文）或"When…use"（英文）开头，禁止摘要式 | 第一批已修正 3 个 |
| **A5** | 引用的 Skill/Agent 存在 | CRITICAL | Markdown 链接 `[name](../<path>/SKILL.md)` 指向的目标文件必须实际存在 | cto-orchestrate 引用 `requesting-code-review` 已出现 |
| **A6** | `## Gotchas` 段存在且非空 | WARN | 段标题必须为 `## Gotchas`（非等效段），且内容非占位注释 | 第一批 8 个等效段待重命名 |
| **A7** | `references/` 声明完整 | WARN | 若 `references/` 目录存在，SKILL.md 必须以列表声明其中所有文件及用途 | §3.1 渐进披露 |

### 4.2 §B：审查原则（Review Principles）

需 AI 或人工判断，不可机械化。

#### B1：内部一致性

> "一个 Skill 内部不应有逻辑重复，不应自相矛盾。"

| 检查项 | 判定方法 |
|--------|---------|
| **语义重复** | 搜索同一 Skill 内两处段落是否表述了相同的指令或规则。措辞不同也算——比对的是语义而非字面 |
| **判定标准不一致** | 若 Skill 在多处定义了同一判断标准（如"什么算架构级变更"），检查是否一致 |
| **自相矛盾** | 搜索强制词（必须/禁止/SHALL/SHALL NOT）和可选词（可/建议/MAY/SHOULD），检查同一主题上是否有冲突 |
| **步骤边界模糊** | 若 Skill 有两个步骤的职责描述高度重叠，标记建议合并或重新划分 |

审查级别：**WARN**

#### B2：跨 Skill 合约正确性

> "Skill 对外部世界的声明必须成立。"

| 合约类型 | 检查项 | 判定方法 |
|---------|--------|---------|
| **引用完整性** | A5 检查链接是否存在；B2 附加检查：**引用的 skill 名称与其 frontmatter `name` 字段是否一致** | 读引用文本 → 查目标 SKILL.md 的 `name` 字段 |
| **前置依赖声明** | 若 Skill A 的 description 或正文声称"在 B 之后运行"，检查 B 是否确实在 CTO 编排中被调用在 A 之前 | 读 A 的前置声明 → 检查 cto-orchestrate 对应流程 |
| **集成链路完整** | 若 Skill 在"集成方式"段描述了自己的触发位置，检查 CTO 编排是否对应 | 读 Skill 的集成声明 → 交叉验证 cto-orchestrate |
| **职责边界声明** | 若 Skill 申明"我不检查 X（那是 Y 的职责）"，检查 Y 是否确实声明了对 X 的职责 | 双向交叉引用验证 |

审查级别：**CRITICAL**（合约破裂 = 系统行为不确定）

#### B3：Anthropic 最佳实践合规

| 原则 | 检查项 | 判定方法 |
|------|--------|---------|
| **Don't State the Obvious** | Skill 是否在教模型已知的通用知识？ | 搜索通用编程概念关键词（`「什么是 TypeScript」` `「Promise 基础」` `「for 循环语法」`等） |
| **Avoid Railroading** | Skill 是否给出了过度僵化的决策树？ | 搜索强制序列模式——步骤间无逻辑依赖则可能是 Railroading |
| **Description 是触发条件** | `description` 场景是否精确匹配模型实际会遇到的触发情境？ | A4 检查格式，B3 检查语义 |

审查级别：**WARN**

#### B4：信息密度与渐进披露

> 保护 AI 的判断力带宽。防止无关信息被加载。

| 检查项 | 标准 |
|--------|------|
| **SKILL.md 行数** | 80~200 行为健康区间。低于 60：可能缺失关键指令。高于 250：详细内容应迁移到 references/ |
| **策略性省略** | 搜索通用知识关键词 → 发现即违规 |
| **references/ 必要性** | 检查 references/ 中每个文件 — 其内容是否在 SKILL.md 中已被全文重复？若是，渐进披露失效 |
| **加载路径** | 检查 SKILL.md 是否声明了所有 references/ 文件及触发条件（模型何时去读它） |

审查级别：**WARN**

### 4.3 与 Anthropic 最佳实践的自洽检查

| 原则 | 本设计的处理 | 是否踩线？ |
|------|------------|-----------|
| Don't State the Obvious | 规则仅检查格式/结构/合约，不教模型怎么写 Skill | ❌ 不踩 |
| Avoid Railroading | 自查是**清单**不是**决策树**，创建者可跳过 | ❌ 不踩 |
| 先放行后观察 | 自查无 FAIL 概念，只有"已确认"和"待审查"；不阻止创建 | ❌ 不踩 |
| Description 是触发条件 | A4 检查格式、B3 检查语义——这是**采纳**最佳实践 | ❌ 不踩 |
| Gotchas 是高信号 | A6 检查 Gotchas 段存在且非空——这是**执行**规范 | ❌ 不踩 |
| 渐进披露 | A7 检查 references/ 声明；B4 检查信息密度——这是**验证**规范 | ❌ 不踩 |

---

## 5. skill-reviewer 结构设计

### 5.1 定位

- **是 Skill，不是 Agent**。由 `knowledge-curator` agent 通过 Task 工具加载，也可被 CTO 手动加载
- 审查对象：`.opencode/skills/<name>/SKILL.md`
- 依赖：加载 `openspec/specs/global/skill-quality-guide.md` 作为审查标准

### 5.2 工作流

```
输入: targetSkills (单个 skill 名 | "all" | 从 modifiedFiles 推断的列表)
──────────────────────────────

步骤 1: 确定审查范围
  ├─ 若 targetSkills = "all" → 扫描 .opencode/skills/*/SKILL.md 全部
  ├─ 若指定名称 → 审查单个
  └─ 若从 modifiedFiles 推断 → 提取路径中 .opencode/skills/<name>/ 的 <name>，去重

步骤 2: 执行 §A 机械规则 (A1~A7)
  ├─ 对每个目标 Skill 逐条检查
  └─ 每条输出: [PASS / FAIL] + 违规位置（文件名:行号）+ 证据

步骤 3: 执行 §B 审查原则 (B1~B4)
  ├─ 加载 Skill 完整内容，逐条判断
  ├─ B2（跨 Skill 合约）需额外读取 cto-orchestrate 和引用的 skill 进行交叉验证
  └─ 每条输出: 问题描述 + 具体行号 + 建议方向
```

### 5.3 输出格式

```markdown
## 🔍 Skill 质量审查报告

**审查范围**: <skill-name> | all (N skills)
**审查时间**: <YYYY-MM-DD HH:mm>

### CRITICAL (N 项)
| 规则 | Skill | 位置 | 说明 |
|------|-------|------|------|

### WARN (N 项)
| 规则 | Skill | 位置 | 说明 |
|------|-------|------|------|

### 统计
- 审查 Skill 数: N
- CRITICAL: N
- WARN: N
```

### 5.4 自身合规

- 核心工作流在 SKILL.md，详细 A/B 规则清单放入 `references/rule-checklist.md`
- Description：`当需要审查 Skill 文件质量、检查编号连续性、跨 Skill 合约、内部一致性和 Anthropic 最佳实践合规时使用`
- 渐进披露：只写步骤和判定逻辑，详细规则引用 `skill-quality-guide.md`
- Gotchas 段：初始占位 `<!-- 暂无 Gotchas，将在 skill-reviewer 实战中积累 -->`

---

## 6. capability-bootstrap 合规改造

三处注入，零阻断。

### 6.1 注入点 ①：步骤 3「生成文件」— 模板内置合规

模板默认满足 A3/A4/A6/A7：
- frontmatter 六字段直接填入（name, description（触发句式）, category, status: draft, created, updated）
- `## Gotchas` 段预置占位注释
- 若含 `references/`，SKILL.md 声明文件清单

### 6.2 注入点 ②：步骤 4「OpenSpec 提案」— 5 条轻量自查

| # | 自查项 | 检查方法 |
|---|--------|---------|
| 1 | 有序列表是否连续无跳号？ | 肉眼扫一遍 1. 2. 3. |
| 2 | 引用的其他 skill/agent 是否存在？ | 确认 `.opencode/skills/` 下目标文件在 |
| 3 | 是否有明显重复的段落？ | Ctrl+F 关键动词，看是否出现两次 |
| 4 | 是否教了模型已知的通用知识？ | 搜「什么是」「基础语法」「for 循环」 |
| 5 | 行数是否在 80~200？ | 超过 200 考虑拆到 references/ |

自查不设 FAIL——不可判定的项标记为「待 skill-reviewer 审查」。

### 6.3 注入点 ③：步骤 5「验证」— 可选深度审查

```markdown
5b. 【可选】深度质量审查 — 若用户选择：
    → 加载 skill-reviewer skill，对当前 Skill 执行完整 A1~A7 + B1~B4 审查
    → 输出审查报告供创建者修正
```

标记为可选项，符合"先放行后观察"理念。

### 6.4 两个 Skill 的关系

```
capability-bootstrap               skill-reviewer
─────────────────                  ─────────────
创建时：自查清单（5 条）  ──────→  审查时：完整 A1~A7 + B1~B4
         ↓                                ↓
    只抓低级错误                      深度交叉验证
    （作者自己能判断的）              （需要上下文的）
```

---

## 7. knowledge-curator 接入

### 7.1 步骤重组

```
现有: 步骤 1 → 2 → 3 → 4 → 5 → 6
改为: 步骤 1 → 2 → 3 → 4 → 5(🆕) → 6(原5) → 7(原6)
```

### 7.2 步骤 5：Skill 质量审查

```markdown
### 步骤 5：Skill 质量审查

**目标**：检查本次变更涉及的 Skill 是否存在编号混乱、逻辑重复、跨 Skill 合约破裂等问题。

**前置条件**：仅当 `modifiedFiles` 包含 `.opencode/skills/**/SKILL.md` 时触发。否则跳过。

**操作**：
1. 从 `modifiedFiles` 提取受影响 Skill 名称列表，去重
2. 通过 Task 工具加载 `skill-reviewer` skill，传入 `targetSkills: <列表>`
3. 接收 skill-reviewer 的结构化审查报告
4. 将 CRITICAL 项纳入整体报告的 CRITICAL 段落，WARN 项纳入 WARN 段落

**跳过条件**：
- 本次变更不涉及任何 `.opencode/skills/` 文件 → 跳过，记录「无需审查」
```

### 7.3 全量模式集成

在 `skill-governance.md §8.3` 全量模式步骤 1「资产盘点」中追加：

```markdown
├─ 🆕 加载 skill-reviewer，对全部 Skill 执行 A1~A7 + B1~B4 审查
└─ 输出: 资产快照 + Skill 质量报告
```

---

## 8. skill-governance.md 同步更新

### 8.1 §10.1 治理矩阵 — 新增 Skill 质量行

```markdown
| **Skill 质量** | **skill-reviewer (skill)** | **编号连续性、内部一致性、跨 Skill 合约、Anthropic 合规** | **轻型每次变更 + 全量周期性** |
```

守护者写 `skill-reviewer (skill)` 而非 knowledge-curator——knowledge-curator 是 orchestrator，skill-reviewer 是它加载的执行工具。

### 8.2 §8.2 轻型模式流程图 — 插入步骤 5

在步骤 4「Evolution 触发式检查」之后、步骤 5「经验捕获」之前，插入步骤 5「Skill 质量审查」。原步骤 5/6 顺延为 6/7。

### 8.3 §9.1 报告结构 — 新增 SKILL_QUALITY 段落

在 CRITICAL / WARN / EVOLUTION_READY / LIFECYCLE / VERIFICATION / STATS 之后新增：

```markdown
### SKILL_QUALITY (N 项) — Skill 内容质量 🆕

| 级别 | 数量 | 说明 |
|------|------|------|
| CRITICAL | N | 编号跳号 / 引用死链 / 跨 Skill 合约破裂 |
| WARN | N | 内部重复 / 内部矛盾 / Anthropic 合规 / 信息密度 |
```

---

## 9. 完整数据流

```
/opsx-apply 完成 → CTO agent
                        │
                        ▼
                 knowledge-curator (轻型)
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
    步骤 1~3        步骤 4         步骤 5 🆕
    文档同步      Evolution     Skill 质量审查
                              │
                              ├─ modifiedFiles 含 Skill? ──否→ 跳过
                              │
                              └─ 是 → 加载 skill-reviewer
                                        │
                                        ├─ §A 机械规则 (A1~A7)
                                        ├─ §B 审查原则 (B1~B4)
                                        │
                                        └─ 报告 → 嵌入 CTO 完工报告
```

---

## 10. 实施建议

1. **第一批**：创建 `skill-quality-guide.md` + `skill-reviewer` skill，先在 `knowledge-curator` 轻型模式中接入
2. **第二批**：改造 `capability-bootstrap`，三处注入合规自查
3. **第三批**：同步更新 `skill-governance.md` 的治理矩阵、流程图、报告结构
4. **后续**（≥ 20 Skill 后）：全量模式下对全部 Skill 执行完整审查；§A 规则稳定后可抽取脚本自动化

---

## 11. 关联文档

- [skill-governance.md](../../openspec/specs/global/skill-governance.md) — Skill 全生命周期治理规范
- [ai-coding-capability.md](../../openspec/specs/global/ai-coding-capability.md) — 项目能力清单
- 变更 `skill-governance-batch1` — 治理基础落地（frontmatter 标准化、Gotchas 补全）
- 变更 `skill-governance-batch2` — 自动化扫描落地（轻型模式、文件夹化）
