# Proposal: integrate-knowledge-layer

## Why

`knowledge/INDEX.md` 已搭建完成，包含 5 个领域的全貌上下文。但当前 `cto-orchestrate` 工作流和 `AGENTS.md` 会话启动流程均未加载知识层，导致 AI 在排查 Bug 和功能开发时无法自动获取领域上下文。`knowledge-layer.md` §9 已明确定义集成点，`docs-curator` agent 已接管归档前的知识层维护，但**运行时加载**这一步仍未实现。

## What Changes

- **修改** `cto-orchestrate` SKILL.md Bug 流程：在阶段〇判定后、阶段一（根因调查）之前，插入「加载 `knowledge/INDEX.md` → 关键词匹配领域条目」步骤
- **修改** `cto-orchestrate` SKILL.md 功能流程：在阶段二（代码影响分析）`codegraph_impact` 之后，插入「查询 `knowledge/INDEX.md` 确认受影响领域的已知约束和陷阱」步骤
- **修改** `AGENTS.md`：在「会话启动时」新增第 5 步「加载 `knowledge/INDEX.md` 获取全域上下文」
- **修改** `knowledge/decisions/ADR-000-template.md`：状态字段枚举值标准化

## Capabilities

### New Capabilities

*（本次变更不引入新 capability，仅修改现有工作流集成点。）*

### Modified Capabilities

- `cto-orchestrate`: Bug 流程和功能流程的行为规格变更——新增知识层加载步骤。这些步骤在 `knowledge-layer.md` §9 已定义。
- `AGENTS.md 会话启动`: 新增步骤 5，加载全局知识索引。

## Impact

| 影响范围 | 说明 |
|----------|------|
| `.opencode/skills/cto-orchestrate/SKILL.md` | Bug 流程 + 功能流程各新增一步 |
| `AGENTS.md` | 会话启动新增第 5 步 |
| `knowledge/decisions/ADR-000-template.md` | 状态枚举标准化 |
