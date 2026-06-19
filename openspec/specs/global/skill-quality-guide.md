# Skill 质量审查指南

> 定义 Skill 内容质量的审查标准。与 `skill-governance.md`（管生命周期）互补，本指南聚焦 **Skill 写得对不对**。
>
> 使用方：`skill-reviewer` skill（由 `knowledge-curator` agent 加载）

## §A：可自动化规则（Mechanical Rules）

skill-reviewer 可确定性地判断对错。

| ID | 规则 | 级别 | 说明 |
|----|------|------|------|
| **A1** | 有序列表编号连续 + 同级标题字形一致 | CRITICAL | `1. → 4.` 跳号、`1.b` 半截编号均违规。中文数字字形（`〇`/`零`/`一`~`五`）在同文件所有同级标题中必须统一，不可混用（如 `阶段〇` 与 `阶段零` 并存） |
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
