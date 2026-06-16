# Design: integrate-knowledge-layer

## Context

`knowledge/INDEX.md` 已包含 5 个领域（行情数据、策略信号、订单执行、数据管道、编排与AI）的完整摘要。`docs-curator` agent 负责归档前更新知识层。但 AI 在 Bug/功能流程中尚未自动加载 INDEX.md，知识层的核心价值（减少盲区搜索）未释放。

## Goals / Non-Goals

**Goals:**
- Bug 流程阶段〇之后，自动加载 INDEX.md 并匹配领域上下文
- 功能流程阶段二之后，补充知识层查询
- 会话启动时，自动加载 INDEX.md 获取全局上下文

**Non-Goals:**
- 不改变 docs-curator 的职责
- 不改变 knowledge/INDEX.md 的数据结构
- 不创建新的 agent 或 command

## Decisions

### 决策 1：Bug 流程加载时机在阶段〇之后、阶段一之前

阶段〇完成判定后，AI 已知道 Bug 涉及的关键词。此时加载 INDEX.md + 领域速查表，命中领域条目后阅读全貌上下文，再进入阶段一（systematic-debugging 根因调查）。这样 AI 在开始调试前已有领域全貌。

### 决策 2：功能流程加载时机在阶段二 codegraph_impact 之后

codegraph_impact 确定了代码影响范围。之后查询 INDEX.md，确认受影响领域的已知约束和陷阱，避免"修好一个弄坏三个"。

### 决策 3：AGENTS.md 步骤 5 紧接步骤 4

步骤 4 是加载 `.opencode/experiences/INDEX.md`，步骤 5 加载 `knowledge/INDEX.md`。两者互补：experiences 提供实战经验，knowledge 提供领域语义索引。

### 决策 4：ADR 模板状态枚举

当前模板状态字段为自由文本。标准化为 `提案 | 已接受 | 已废弃 | 已取代`，并增加「相关 ADR」字段记录取代关系。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| INDEX.md 加载增加 AI token 消耗 | INDEX.md ~260 行，约 3K tokens。Bug/功能流程通常消耗 20K+ tokens，占比 <15%，可接受 |
| 领域速查表关键词不匹配导致命中失败 | 速查表设计为模糊匹配（"行情、K线、tick" 多项覆盖同一领域），容错率高 |
