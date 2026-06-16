# Proposal: add-docs-curator-agent

## Why

CTO agent 的完工报告已膨胀到 12 行，其中文档同步检查 + 知识层维护 + 经验捕获属于领域知识工作而非编排决策。随着项目规模增长（更多包、更多 spec、知识层持续填充），这些"杂项"会线性增加 CTO 的认知负荷，背离其"导演"定位。需要在 CTO 和现有 subagent 之间补充一个文档维护者，把文档同步和知识层更新的**执行**从 CTO 中剥离。

## What Changes

- **新增** `docs-curator` subagent（`.opencode/agent/docs-curator.md`）及其配套 skill（`.opencode/skills/docs-curator/SKILL.md`）
- **修改** `cto-orchestrate` SKILL.md：步骤 2（文档同步检查）和步骤 4（经验捕获与知识层维护）→ 替换为调用 docs-curator subagent
- **修改** `cto-orchestrate` SKILL.md 完工报告模板：`📖 Docs Sync` + `🧠 知识层维护` 两行 → 合并为 `📚 Docs Curator` 一行
- **修改** `cto.md` agent 定义：声明 docs-curator 为可用 subagent
- **修改** `knowledge-layer.md` §8.4：维护责任归属从 CTO → docs-curator
- **修改** `ai-coding-capability.md`：§2.1 新增 agent 条目、§2.5 拓扑图 + §5.1 集成点更新、§3 新增缺口条目

## Capabilities

### New Capabilities

- `docs-curator-agent`: 变更实施后、归档前，一站式完成 README 同步、architecture-overview 检查、知识层维护（bugs/lessons/change-index/INDEX.md/domains）、经验捕获，输出结构化文档维护报告供 CTO 聚合到完工报告。

### Modified Capabilities

*（本次变更不修改已有 spec 级别的需求契约，仅调整工作流中步骤的执行主体和完工报告模板格式。）*

## Impact

| 影响范围 | 说明 |
|----------|------|
| `.opencode/agent/` | 新增 `docs-curator.md` |
| `.opencode/skills/docs-curator/` | 新增 `SKILL.md` |
| `.opencode/skills/cto-orchestrate/SKILL.md` | 步骤 2/4 替换 + 完工报告模板合并一行 |
| `.opencode/agent/cto.md` | 声明新 subagent |
| `openspec/specs/global/knowledge-layer.md` | §8.4 维护责任归属更新 |
| `openspec/specs/global/ai-coding-capability.md` | §2.1/§2.5/§3/§5.1 更新 |
